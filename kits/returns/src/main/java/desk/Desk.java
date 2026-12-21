package desk;

import java.util.*;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@SpringBootApplication
@RestController
public class Desk {
    private final JdbcTemplate db;

    public Desk(JdbcTemplate db) { this.db = db; }
    public static void main(String[] args) { SpringApplication.run(Desk.class, args); }

    @GetMapping("/desk")
    public Map<String, Object> overview() {
        return Map.of("orders", db.queryForList("SELECT * FROM orders ORDER BY code"),
            "tickets", db.queryForList("SELECT * FROM tickets ORDER BY created DESC"),
            "events", db.queryForList("SELECT * FROM events ORDER BY happened DESC"));
    }

    private void requireOne(int rows) {
        if (rows != 1) throw new ResponseStatusException(HttpStatus.CONFLICT);
    }

    @PostMapping("/tickets")
    @Transactional
    public UUID request(@RequestParam String code, @RequestParam int qty) {
        if (qty < 1 || qty > 40) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        requireOne(db.update("UPDATE orders SET remaining=remaining-? WHERE code=? AND remaining>=?", qty, code, qty));
        UUID id = UUID.randomUUID();
        db.update("INSERT INTO tickets(id,code,qty) VALUES(?,?,?)", id, code, qty);
        db.update("INSERT INTO events(ticket,action) VALUES(?,'requested')", id);
        return id;
    }

    @PostMapping("/tickets/{id}")
    @Transactional
    public void decide(@PathVariable UUID id, @RequestParam boolean approve) {
        String action = approve ? "approved" : "rejected";
        requireOne(db.update("""
            UPDATE tickets t SET status=?, refund=CASE WHEN ? THEN qty*o.cents ELSE 0 END
            FROM orders o WHERE t.code=o.code AND t.id=? AND t.status='pending'
            """, action, approve, id));
        requireOne(db.update("""
            UPDATE orders o SET remaining=remaining+CASE WHEN ? THEN 0 ELSE qty END,
            restocked=restocked+CASE WHEN ? THEN qty ELSE 0 END
            FROM tickets t WHERE t.id=? AND t.code=o.code
            """, approve, approve, id));
        db.update("INSERT INTO events(ticket,action) VALUES(?,?)", id, action);
    }
}
