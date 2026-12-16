package desk;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

@SpringBootApplication
@RestController
public class Desk {
    private final JdbcTemplate db;
    public Desk(JdbcTemplate db) { this.db = db; }
    public static void main(String[] args) { SpringApplication.run(Desk.class, args); }

    @GetMapping("/slots")
    public List<Map<String,Object>> slots() {
        return db.queryForList("select slot, reference from inspections order by slot");
    }

    @PostMapping("/slots/{slot}")
    @ResponseStatus(HttpStatus.CREATED)
    public void reserve(@PathVariable LocalDate slot, @RequestParam String reference) {
        if (reference.isBlank() || reference.length() > 64)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        int added = db.update("insert into inspections values (?, ?) on conflict do nothing", slot, reference.strip());
        if (added == 0) throw new ResponseStatusException(HttpStatus.CONFLICT);
    }

    @DeleteMapping("/slots/{slot}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancel(@PathVariable LocalDate slot) {
        if (db.update("delete from inspections where slot = ?", slot) == 0)
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    }
}
