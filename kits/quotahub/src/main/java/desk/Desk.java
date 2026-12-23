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
    record Request(String workspace,String id,String action,int amount,int seconds) {}

    private void validate(String key) {
        if (key==null || !key.matches("[A-Za-z0-9_-]{1,40}"))
            throw new ResponseStatusException(BAD_REQUEST);
    }

    @GetMapping("/api")
    public Map<String,?> usage(@RequestParam(defaultValue="team") String workspace) {
        validate(workspace);
        var rows = db.queryForList("""
            SELECT id,amount,CASE WHEN committed THEN 'consumed'
            WHEN expires <= statement_timestamp() THEN 'expired' ELSE 'held' END AS state
            FROM holds WHERE workspace=? ORDER BY id
            """,workspace);
        int used=0, held=0;
        for (var row : rows) {
            if ("consumed".equals(row.get("state"))) used+=(int)row.get("amount");
            if ("held".equals(row.get("state"))) held+=(int)row.get("amount");
        }
        int limit=db.queryForObject("SELECT coalesce((SELECT quota FROM workspaces WHERE name=?),100)",Integer.class,workspace);
        return Map.of("workspace",workspace,"available",limit-used-held,"consumed",used,"reserved",held,"requests",rows);
    }

    @Transactional
    @PostMapping("/api")
    public Map<String,?> apply(@RequestBody Request r) {
        validate(r.workspace());
        validate(r.id());
        String w=r.workspace();
        db.update("INSERT INTO workspaces(name) VALUES (?) ON CONFLICT DO NOTHING",w);
        db.queryForObject("SELECT quota FROM workspaces WHERE name=? FOR UPDATE",Integer.class,w);
        if ("reserve".equals(r.action())) reserve(r);
        else if ("commit".equals(r.action())) {
            int changed=db.update("""
                UPDATE holds SET committed=true WHERE workspace=? AND id=?
                AND (committed OR expires>statement_timestamp())
                """,w,r.id());
            if (changed==0) throw new ResponseStatusException(CONFLICT);
        } else throw new ResponseStatusException(BAD_REQUEST);
        return usage(w);
    }

    private void reserve(Request r) {
        if (r.amount()<=0 || r.seconds()<1 || r.seconds()>86400)
            throw new ResponseStatusException(BAD_REQUEST);
        var prior=db.queryForList("SELECT amount,seconds FROM holds WHERE workspace=? AND id=?",r.workspace(),r.id());
        if (!prior.isEmpty()) {
            if ((int)prior.get(0).get("amount")!=r.amount() || (int)prior.get(0).get("seconds")!=r.seconds())
                throw new ResponseStatusException(CONFLICT);
            return;
        }
        if ((int)usage(r.workspace()).get("available")<r.amount()) throw new ResponseStatusException(CONFLICT);
        db.update("""
            INSERT INTO holds(workspace,id,amount,seconds,expires)
            VALUES (?,?,?,?,statement_timestamp()+make_interval(secs => ?))
            """,r.workspace(),r.id(),r.amount(),r.seconds(),r.seconds());
    }
}
