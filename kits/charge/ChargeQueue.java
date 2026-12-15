import com.sun.net.httpserver.*;
import java.net.*;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.*;
import static java.nio.charset.StandardCharsets.UTF_8;

// Single local operator. One JVM owns the queue file.
public class ChargeQueue {
    record Ticket(UUID id, String label) {}
    static final int BAYS = 2;
    private final Path file;
    private final List<Ticket> queue = new ArrayList<>();

    ChargeQueue(Path file) throws Exception {
        this.file = file;
        if (Files.exists(file)) {
            for (String line : Files.readAllLines(file)) {
                String[] fields = line.split("\t", -1);
                if (fields.length != 2) throw new IllegalArgumentException("Malformed queue file");
                UUID id = UUID.fromString(fields[0]);
                validate(fields[1]);
                if (queue.stream().anyMatch(t -> t.id().equals(id))) throw new IllegalArgumentException();
                queue.add(new Ticket(id, fields[1]));
            }
        }
    }

    private void validate(String label) {
        if (!label.matches("[A-Z0-9][A-Z0-9-]{0,15}") || queue.size() >= 100 ||
            queue.stream().anyMatch(t -> t.label().equals(label)))
            throw new IllegalArgumentException("Use a unique tag and keep the queue under 100.");
    }

    private void save(List<Ticket> next) throws Exception {
        Path temp = Files.createTempFile(file.toAbsolutePath().getParent(), "station-", ".tmp");
        try {
            Files.write(temp, next.stream().map(t -> t.id()+"\t"+t.label()).toList());
            Files.move(temp, file, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            queue.clear();
            queue.addAll(next);
        } finally {
            Files.deleteIfExists(temp);
        }
    }

    synchronized void arrive(String input) throws Exception {
        String label = input.strip().toUpperCase(Locale.ROOT);
        validate(label);
        var next = new ArrayList<>(queue);
        next.add(new Ticket(UUID.randomUUID(), label));
        save(next);
    }

    synchronized void leave(UUID id, boolean charging) throws Exception {
        var next = new ArrayList<>(queue);
        int index = 0;
        while (index < next.size() && !next.get(index).id().equals(id)) index++;
        if (index == next.size() || (index < BAYS) != charging)
            throw new IllegalArgumentException("This ticket changed. Reload the board.");
        next.remove(index);
        save(next);
    }

    synchronized List<Ticket> snapshot() { return List.copyOf(queue); }

    String board() {
        var tickets = snapshot();
        var html = new StringBuilder("""
            <!doctype html><html lang="en"><meta charset="utf-8">
            <meta name="viewport" content="width=device-width,initial-scale=1">
            <title>Charge Queue</title><style>
            *{box-sizing:border-box}body{max-width:840px;margin:5vh auto;background:#101b2a;color:#eef5ff;font:16px/1.55 system-ui;padding:1rem}
            h1{font-size:clamp(2rem,7vw,4rem);margin:0;letter-spacing:-.06em}
            strong{color:#95efc6}section{padding:1.3rem;border-radius:18px;background:#1d2d41;margin-top:1rem}
            form{display:flex;flex-wrap:wrap;gap:.8rem;align-items:center;justify-content:space-between}
            section form{border-top:1px solid #415063;padding:1rem 0}h2{margin-top:0}
            input,button{padding:.7rem 1rem;border-radius:10px;border:none;font:inherit;max-width:100%}
            input{display:block;width:100%}label{flex:auto;min-width:0}
            button{cursor:pointer;background:#95efc6;color:#102435;font-weight:bold}section button{background:#deebfe}
            </style><strong>STATION / 01</strong><h1>Charge Queue</h1>
            <p>Use anonymous tags. The first waiting vehicle moves up when a session ends.</p>
            <form method="post" action="/join"><label>Vehicle tag
            <input name="tag" required maxlength="16" pattern="[a-zA-Z0-9][a-zA-Z0-9\\-]*" placeholder="EV-24"></label>
            <button>Check in</button></form>
            """);
        for (boolean active : new boolean[]{true,false}) {
            int size = active ? Math.min(BAYS,tickets.size()) : Math.max(0,tickets.size()-BAYS);
            html.append("<section><h2>").append(active ? "Charging " + size + " / " + BAYS : "Waiting " + size).append("</h2>");
            if (size == 0) html.append(active ? "All bays available." : "No vehicles waiting.");
            for (int i=0;i<size;i++) {
                var ticket = tickets.get(active ? i : i+BAYS);
                html.append("<form method=post action=/").append(active ? "finish" : "cancel").append("><strong>")
                    .append(active ? "" : (i+1)+". ").append(ticket.label()).append("</strong><button name=id value=")
                    .append(ticket.id()).append(">").append(active ? "Finish" : "Cancel").append("</button></form>");
            }
            html.append("</section>");
        }
        return html.append("</html>").toString();
    }

    static void send(HttpExchange x, int code, String html) throws Exception {
        byte[] bytes = html.getBytes(UTF_8);
        x.getResponseHeaders().set("Content-Type","text/html; charset=utf-8");
        x.sendResponseHeaders(code,bytes.length);
        x.getResponseBody().write(bytes);
    }

    void handle(HttpExchange x, String host) {
        try (x) {
            String path=x.getRequestURI().getPath();
            var headers=x.getRequestHeaders();
            x.getResponseHeaders().set("Cache-Control","no-store");
            x.getResponseHeaders().set("Content-Security-Policy","default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'");
            if (!host.equals(headers.getFirst("Host"))) { send(x,403,"Use the local URL."); return; }
            if ("GET".equals(x.getRequestMethod()) && path.equals("/")) { send(x,200,board()); return; }
            if (!"POST".equals(x.getRequestMethod()) || !Set.of("/join","/finish","/cancel").contains(path)) {
                send(x,404,"Unknown action."); return;
            }
            if (!("http://"+host).equals(headers.getFirst("Origin"))) { send(x,403,"Use the station form."); return; }
            try {
                byte[] body=x.getRequestBody().readNBytes(256);
                String[] pair=new String(body,UTF_8).split("=",2);
                if (body.length==256 || pair.length!=2 || !pair[0].equals(path.equals("/join")?"tag":"id"))
                    throw new IllegalArgumentException();
                String value=URLDecoder.decode(pair[1],UTF_8);
                if (path.equals("/join")) arrive(value);
                else leave(UUID.fromString(value),path.equals("/finish"));
            } catch (IllegalArgumentException invalid) {
                send(x,409,"Check for a duplicate or invalid tag, a full queue or a changed ticket. <a href='/'>Reload board</a>");
                return;
            } catch (Exception failure) {
                send(x,500,"Could not save the queue. Check storage and reload."); return;
            }
            x.getResponseHeaders().set("Location","/");
            x.sendResponseHeaders(303,-1);
        } catch (Exception e) { System.err.println("Request failed: "+e.getClass().getSimpleName()); }
    }

    public static void main(String[] args) throws Exception {
        int port=Integer.parseInt(System.getenv().getOrDefault("PORT","8080"));
        String host="127.0.0.1:"+port;
        var station=new ChargeQueue(Path.of("station.tsv"));
        var server=HttpServer.create(new InetSocketAddress("127.0.0.1",port),0);
        server.createContext("/",x -> station.handle(x,host));
        server.setExecutor(Executors.newFixedThreadPool(4));
        server.start();
        System.out.println("Open http://"+host+"/");
    }
}
