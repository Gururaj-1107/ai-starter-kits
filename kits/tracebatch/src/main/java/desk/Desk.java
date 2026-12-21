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

    private String checked(String value) {
        if (value == null || !value.matches("[A-Za-z0-9][A-Za-z0-9 -]{0,47}"))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        return value.strip();
    }

    @GetMapping("/lots")
    public Map<String,Object> list() {
        return Map.of("lots", db.queryForList("""
            SELECT l.*,s.name FROM lots l JOIN suppliers s ON l.supplier=s.code ORDER BY l.code
            """), "shipments", db.queryForList("SELECT * FROM shipments ORDER BY lot, site"));
    }

    @PostMapping("/lots")
    @Transactional
    public Map<String,Object> add(@RequestBody Map<String,String> data) {
        int count = db.update("""
            INSERT INTO lots(code,supplier,product) SELECT ?,code,? FROM suppliers
            WHERE code=? ON CONFLICT DO NOTHING
            """,checked(data.get("code")),checked(data.get("product")),checked(data.get("supplier")));
        if (count == 0) throw new ResponseStatusException(HttpStatus.CONFLICT);
        return list();
    }

    @PostMapping("/lots/ship")
    @Transactional
    public Map<String,Object> ship(@RequestBody Map<String,String> data) {
        String code = checked(data.get("code"));
        if (!checked(data.get("units")).matches("[1-9][0-9]{0,5}"))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        if (db.queryForList("SELECT code FROM lots WHERE code=? AND recall IS NULL FOR UPDATE",code).isEmpty())
            throw new ResponseStatusException(HttpStatus.CONFLICT);
        int count = db.update("INSERT INTO shipments VALUES(?,?,?) ON CONFLICT DO NOTHING",
            code,checked(data.get("site")),Integer.valueOf(data.get("units").strip()));
        if (count == 0) throw new ResponseStatusException(HttpStatus.CONFLICT);
        return list();
    }

    @PostMapping("/lots/recall")
    @Transactional
    public Map<String,Object> recall(@RequestBody Map<String,String> data) {
        int count = db.update("UPDATE lots SET recall=?,recalled_at=now() WHERE code=? AND recall IS NULL",
            checked(data.get("reason")), checked(data.get("code")));
        if (count == 0) throw new ResponseStatusException(HttpStatus.CONFLICT);
        return list();
    }
}
