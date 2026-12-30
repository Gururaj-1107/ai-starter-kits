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
    record Request(String action, String origin, String destination, int units, long id) {}

    @GetMapping("/api")
    public Object summary(){
        return Map.of("stock",db.queryForList("SELECT * FROM stock ORDER BY location"),
            "transfers",db.queryForList("SELECT * FROM transfers ORDER BY id DESC"));
    }

    @Transactional
    @PostMapping("/api")
    public Object transfer(@RequestBody Request r){
        if(r.action==null) throw new ResponseStatusException(BAD_REQUEST);
        switch(r.action){
            case "request" -> {
                if(r.units<1 || r.units>300 || r.origin==null || r.destination==null || r.origin.equals(r.destination)
                   || db.queryForObject("SELECT count(*) FROM stock WHERE location IN (?,?)",Integer.class,r.origin,r.destination)!=2)
                    throw new ResponseStatusException(BAD_REQUEST);
                db.update("INSERT INTO transfers(origin,destination,units) VALUES(?,?,?)",r.origin,r.destination,r.units);
            }
            case "approve", "reject" -> {
                if(db.update("UPDATE transfers SET state=? WHERE id=? AND state='requested'",
                    r.action.equals("approve")?"approved":"rejected",r.id)!=1) throw new ResponseStatusException(CONFLICT);
            }
            case "dispatch" -> {
                if(db.update("UPDATE transfers SET state='dispatched' WHERE id=? AND state='approved'",r.id)!=1 ||
                   db.update("UPDATE stock s SET units=s.units-t.units FROM transfers t WHERE t.id=? AND s.location=t.origin AND s.units>=t.units",r.id)!=1)
                    throw new ResponseStatusException(CONFLICT);
            }
            case "receive" -> {
                if(r.units<1 || r.units>300 || db.update("UPDATE transfers SET received=received+?, state=CASE WHEN received+?=units THEN 'received' ELSE 'dispatched' END WHERE id=? AND state='dispatched' AND received+?<=units",
                    r.units,r.units,r.id,r.units)!=1) throw new ResponseStatusException(CONFLICT);
                db.update("UPDATE stock s SET units=s.units+? FROM transfers t WHERE t.id=? AND s.location=t.destination",r.units,r.id);
            }
            default -> throw new ResponseStatusException(BAD_REQUEST);
        }
        return summary();
    }
}
