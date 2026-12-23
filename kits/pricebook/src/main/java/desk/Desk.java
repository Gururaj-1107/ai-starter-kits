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
    record Revision(String sku, java.time.LocalDate effective, Integer cents) {}

    private void validate(String sku, java.time.LocalDate day) {
        if(sku == null || !sku.matches("[A-Z0-9_-]{1,32}") || day == null ||
           day.getYear()<1 || day.getYear()>9999) throw new ResponseStatusException(BAD_REQUEST);
    }

    @Transactional
    @PostMapping("/api")
    public Map<String,Object> revise(@RequestBody Revision item) {
        validate(item.sku(),item.effective());
        if(item.cents()==null || item.cents()<=0) throw new ResponseStatusException(BAD_REQUEST);
        int count=db.update("INSERT INTO prices VALUES (?,?,?) ON CONFLICT DO NOTHING",
            item.sku(),item.effective(),item.cents());
        if(count==0) throw new ResponseStatusException(CONFLICT);
        return lookup(item.sku(), item.effective());
    }

    @GetMapping("/api")
    public Map<String,Object> lookup(@RequestParam String sku, @RequestParam java.time.LocalDate day) {
        validate(sku, day);
        return Map.of("sku",sku,"history",db.queryForList(
            "SELECT effective::text AS day,cents FROM prices WHERE sku=? AND effective<=? ORDER BY effective DESC",
            sku,day));
    }
}
