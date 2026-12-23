package desk;

import java.util.*;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import static org.springframework.http.HttpStatus.*;

@SpringBootApplication
@RestController
public class Desk {
    private final JdbcTemplate db;
    public Desk(JdbcTemplate db) { this.db = db; }
    public static void main(String[] args) { SpringApplication.run(Desk.class, args); }
    public record Scan(String code, String event, String state) {}
    private static final Map<String,List<String>> transitions = Map.of(
        "", List.of("Received"), "Received", List.of("Transit"),
        "Transit", List.of("Exception","Delivered"), "Exception", List.of("Transit"));

    @GetMapping("/api")
    public List<Map<String,Object>> history(@RequestParam String code) {
        return db.queryForList("select event,state,recorded from scan where code=? order by id",code);
    }

    @PostMapping("/api")
    @Transactional
    public List<Map<String,Object>> scan(@RequestBody Scan s) {
        if (s.code()==null || !s.code().matches("[A-Za-z0-9-]{1,40}") ||
            s.event()==null || !s.event().matches("[A-Za-z0-9-]{1,60}") || s.state()==null)
            throw new ResponseStatusException(BAD_REQUEST);
        db.update("insert into parcel values(?) on conflict do nothing",s.code());
        db.queryForObject("select code from parcel where code=? for update",String.class,s.code());
        var events = history(s.code());
        for (var row : events) {
            if (!row.get("event").equals(s.event())) continue;
            if (row.get("state").equals(s.state())) return events;
            throw new ResponseStatusException(CONFLICT);
        }
        String current = events.isEmpty() ? "" : events.get(events.size()-1).get("state").toString();
        if (!transitions.getOrDefault(current,List.of()).contains(s.state()))
            throw new ResponseStatusException(CONFLICT);
        db.update("insert into scan(code,event,state) values(?,?,?)",s.code(),s.event(),s.state());
        return history(s.code());
    }
}
