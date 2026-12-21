package desk;

import java.util.*;
import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.ResponseEntity;

@SpringBootApplication
@RestController
public class Desk {
    private final JdbcTemplate db;
    public Desk(JdbcTemplate db) { this.db = db; }
    public static void main(String[] args) { SpringApplication.run(Desk.class, args); }

    @GetMapping("/seats")
    public List<Map<String,Object>> list() {
        return db.queryForList("select seat,ticket,confirmed,expires from seats where confirmed or expires>now() order by seat");
    }

    @PostMapping("/seats/{seat}")
    public ResponseEntity<?> hold(@PathVariable String seat) {
        if (!seat.matches("[A-C][1-8]")) return ResponseEntity.badRequest().build();
        UUID id = UUID.randomUUID();
        int count = db.update("""
            insert into seats(seat,ticket,expires) values(?,?,now()+interval '5 minutes')
            on conflict(seat) do update set ticket=excluded.ticket, expires=excluded.expires
            where not seats.confirmed and seats.expires<=now()
            """, seat,id);
        return count==1 ? ResponseEntity.status(201).body(id) : ResponseEntity.status(409).build();
    }

    @PutMapping("/tickets/{id}")
    public ResponseEntity<Void> confirm(@PathVariable UUID id) {
        return result(db.update("update seats set confirmed=true where ticket=? and expires>now() and not confirmed",id));
    }

    @DeleteMapping("/tickets/{id}")
    public ResponseEntity<Void> cancel(@PathVariable UUID id) {
        return result(db.update("delete from seats where ticket=?",id));
    }

    private ResponseEntity<Void> result(int count) {
        return ResponseEntity.status(count==1?204:409).build();
    }
}
