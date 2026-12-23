package desk;

import java.util.List;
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
    public static void main(String[] args) { SpringApplication.run(Desk.class, args); }

    record Entry(String id, String debit, String credit, int cents, String reversal) {}

    @GetMapping("/api")
    public Map<String,?> journal() {
        var balances = db.queryForList("""
            SELECT code, coalesce(sum(case when debit=code then cents else -cents end),0) AS net
            FROM accounts LEFT JOIN entries ON code=debit OR code=credit
            GROUP BY code ORDER BY code
            """);
        return Map.of("balances", balances, "entries", db.queryForList("SELECT * FROM entries ORDER BY id"));
    }

    private Entry find(String id) {
        return db.query("SELECT * FROM entries WHERE id=?", (r,i) -> new Entry(
            r.getString("id"), r.getString("debit"), r.getString("credit"),
            r.getInt("cents"), r.getString("reversal")), id).stream().findFirst().orElse(null);
    }

    @Transactional
    @PostMapping("/api")
    public Map<String,?> post(@RequestBody Entry input) {
        if (input.id()==null || !input.id().matches("[a-zA-Z0-9_-]{1,40}"))
            throw new ResponseStatusException(BAD_REQUEST);
        Entry e = input;
        if (input.reversal()!=null) {
            Entry original = find(input.reversal());
            if (original==null || original.reversal()!=null || original.id().equals(input.id()))
                throw new ResponseStatusException(BAD_REQUEST);
            e = new Entry(input.id(),original.credit(),original.debit(),original.cents(),original.id());
        }
        if (e.cents()<=0 || e.debit()==null || e.credit()==null ||
            db.queryForObject("SELECT count(*) FROM accounts WHERE code IN (?,?)",Integer.class,
                e.debit(),e.credit())!=2) throw new ResponseStatusException(BAD_REQUEST);
        int rows = db.update("INSERT INTO entries(id,debit,credit,cents,reversal) VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING",
            e.id(),e.debit(),e.credit(),e.cents(),e.reversal());
        if (rows==0 && !e.equals(find(e.id()))) throw new ResponseStatusException(CONFLICT);
        return journal();
    }
}
