package desk;

import java.util.Map;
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
    public static void main(String[] args) { SpringApplication.run(Desk.class,args); }
    record Request(String tag, String action) {}

    private void validate(String tag) {
        if (tag == null || !tag.matches("[A-Z0-9_-]{1,32}"))
            throw new ResponseStatusException(BAD_REQUEST);
    }

    @Transactional
    @PostMapping("/api")
    public Map<String,Object> recordMovement(@RequestBody Request request) {
        String tag = request.tag();
        validate(tag);
        boolean checkout = "checkout".equals(request.action());
        if (!checkout && !"return".equals(request.action())) throw new ResponseStatusException(BAD_REQUEST);
        db.update("INSERT INTO cups(tag) VALUES(?) ON CONFLICT DO NOTHING", tag);
        boolean held = db.queryForObject("SELECT held FROM cups WHERE tag=? FOR UPDATE", Boolean.class, tag);
        if (held == checkout) throw new ResponseStatusException(CONFLICT);
        db.update("UPDATE cups SET held=? WHERE tag=?", checkout, tag);
        db.update("INSERT INTO movements(tag,delta) VALUES(?,?)", tag, checkout ? 200 : -200);
        return ledger(tag);
    }

    @GetMapping("/api")
    public Map<String,Object> ledger(@RequestParam String tag) {
        validate(tag);
        var history = db.queryForList("SELECT delta, created FROM movements WHERE tag=? ORDER BY id DESC LIMIT 50", tag);
        boolean held = !history.isEmpty() && (int)history.get(0).get("delta") > 0;
        return Map.of("tag",tag,"history",history,"balance",held ? 200 : 0);
    }
}
