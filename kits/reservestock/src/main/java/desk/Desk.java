package desk;

import java.util.Map;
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
    public record Order(String sku, int quantity, int seconds) {}

    @GetMapping("/stock")
    public Map<String,Object> list() {
        return Map.of("products", db.queryForList("""
            SELECT p.sku,p.capacity-coalesce(sum(h.quantity),0) available FROM products p
            LEFT JOIN holds h ON h.sku=p.sku AND NOT h.cancelled AND h.expires>now()
            GROUP BY p.sku ORDER BY p.sku
            """), "active", db.queryForList("""
            SELECT id,sku,quantity,expires FROM holds WHERE NOT cancelled AND expires>now() ORDER BY id DESC
            """));
    }

    @PostMapping("/hold")
    @Transactional
    public Map<String,Long> reserve(@RequestBody Order item) {
        if (item.quantity()<1 || item.seconds()<1 || item.seconds()>3600)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        // All writers for this SKU acquire the same lock before reading active quantities.
        var caps = db.queryForList("SELECT capacity FROM products WHERE sku=? FOR UPDATE",Integer.class,item.sku());
        if (caps.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        long used = db.queryForObject("""
            SELECT coalesce(sum(quantity),0) FROM holds WHERE sku=? AND NOT cancelled AND expires>clock_timestamp()
            """,Long.class,item.sku());
        if (used+item.quantity()>caps.get(0)) throw new ResponseStatusException(HttpStatus.CONFLICT);
        long id = db.queryForObject("""
            INSERT INTO holds(sku,quantity,expires) VALUES (?,?,clock_timestamp()+make_interval(secs => ?)) RETURNING id
            """, Long.class,item.sku(),item.quantity(),item.seconds());
        return Map.of("id",id);
    }

    @PostMapping("/cancel/{id}")
    public Map<String,Integer> cancel(@PathVariable long id) {
        int rows = db.update("UPDATE holds SET cancelled=true WHERE id=? AND NOT cancelled AND expires>now()",id);
        if (rows!=1) throw new ResponseStatusException(HttpStatus.CONFLICT);
        return Map.of("cancelled",rows);
    }
}
