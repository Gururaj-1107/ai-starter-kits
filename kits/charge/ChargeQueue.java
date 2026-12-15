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

    private static class BoardError extends IllegalArgumentException {
        BoardError(String message) { super(message); }
    }

    private void validate(String label) {
        if (!label.matches("[A-Z0-9][A-Z0-9-]{0,15}"))
            throw new BoardError("Enter up to 16 letters, digits or hyphens. Start with a letter or digit.");
        if (queue.stream().anyMatch(t -> t.label().equals(label)))
            throw new BoardError("This tag is already checked in. Choose another tag.");
        if (queue.size() >= 100)
            throw new BoardError("The station is full. Finish a session or cancel a waiting ticket first.");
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
            throw new BoardError("This ticket changed. Check its current position below.");
        next.remove(index);
        save(next);
    }

    synchronized List<Ticket> snapshot() { return List.copyOf(queue); }

    String board(String error) {
        var tickets = snapshot();
        var html = new StringBuilder("""
            <!doctype html><html lang="en"><meta charset="utf-8">
            <meta name="viewport" content="width=device-width,initial-scale=1">
            <title>Charge Queue</title><style>
            *{box-sizing:border-box}body{max-width:1080px;margin:auto;background:#101b2a;color:#eef5ff;font:16px/1.55 system-ui;padding:clamp(1rem,4vw,3rem)}
            h1{font-size:clamp(2rem,5vw,3rem);margin:0;letter-spacing:-.05em}
            body>strong{letter-spacing:.14em;font-size:.8rem}p{color:#c7d6e9;margin:.2rem 0 1.4rem}
            strong{color:#95efc6;overflow-wrap:anywhere}section{min-width:0;padding:1.3rem;border-radius:18px;background:#1d2d41;border:1px solid #33475f}
            main{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem;margin-top:1.6rem;align-items:start}
            form{display:flex;flex-wrap:wrap;gap:.8rem;align-items:end;justify-content:space-between}
            section form{border-top:1px solid #415063;padding:1rem 0;align-items:center}h2{margin-top:0;font-size:1.25rem}
            section form:last-child{padding-bottom:0}section+section strong{color:#ffcf86}
            [role=alert]{color:#ffe3b6;background:#402d1d;padding:.9rem;border-radius:10px}
            input,button{padding:.7rem 1rem;border-radius:10px;border:none;font:inherit;max-width:100%}
            input{display:block;width:100%;margin-top:.35rem}label{flex:1 1 14rem;min-width:0}
            button{cursor:pointer;background:#95efc6;color:#102435;font-weight:bold}section button{background:#deebfe}
            button:hover{filter:brightness(.9)}
            @media(max-width:800px){main{grid-template-columns:1fr}}
            @media(max-width:430px){body>form button{width:100%}}
            </style><strong>STATION / 01</strong><h1>Charge Queue</h1>
            <p>Use anonymous tags. The first waiting vehicle moves up when a session ends.</p>
            """);
        if (error != null) html.append("<p role=alert>").append(error.replace("&","&amp;").replace("<","&lt;")).append("</p>");
        html.append("""
            <form method="post" action="/join"><label>Vehicle tag
            <input name="tag" required maxlength="16" pattern="[a-zA-Z0-9][a-zA-Z0-9\\-]*" placeholder="EV-24"></label>
            <button>Check in</button></form><main>
            """);
        for (boolean active : new boolean[]{true,false}) {
            int size = active ? Math.min(BAYS,tickets.size()) : Math.max(0,tickets.size()-BAYS);
            html.append("<section><h2>").append(active ? "Charging " + size + " / " + BAYS : "Waiting " + size).append("</h2>");
            if (size == 0) html.append(active ? "All bays available." : "No vehicles waiting.");
            for (int i=0;i<size;i++) {
                var ticket = tickets.get(active ? i : i+BAYS);
                html.append("<form method=post action=/").append(active ? "finish" : "cancel").append("><strong>")
                    .append(active ? "" : (i+1)+". ").append("<span>").append(ticket.label()).append("</span></strong><button name=id value=")
                    .append(ticket.id()).append(">").append(active ? "Finish" : "Cancel").append("</button></form>");
            }
            html.append("</section>");
        }
        return html.append("</main></html>").toString();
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
            if ("GET".equals(x.getRequestMethod()) && path.equals("/")) { send(x,200,board(null)); return; }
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
            } catch (BoardError conflict) {
                send(x,409,board(conflict.getMessage()));
                return;
            } catch (IllegalArgumentException invalid) {
                send(x,400,board("Invalid request. Please use the controls below."));
                return;
            } catch (Exception failure) {
                send(x,500,board("Could not save the queue. Check storage and retry.")); return;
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
