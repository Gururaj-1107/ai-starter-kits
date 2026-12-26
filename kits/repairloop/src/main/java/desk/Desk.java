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
    record Request(String action, Long id, String value) {}

    void assign(long id, String name) {
        if (db.update("UPDATE repairs SET technician=? WHERE id=? AND technician IS NULL",name,id)!=1)
            throw new ResponseStatusException(CONFLICT);
    }

    @GetMapping("/api")
    public Map<String,Object> list() {
        return Map.of("orders",db.queryForList("SELECT * FROM repairs ORDER BY id DESC"),
            "stock",db.queryForObject("SELECT quantity FROM parts WHERE id=1",Integer.class),
            "history",db.queryForList("SELECT ticket,entry,recorded FROM history ORDER BY seq"));
    }

    @Transactional
    @PostMapping("/api")
    public Map<String,Object> update(@RequestBody Request r) {
        String value=r.value()==null?"":r.value().strip();
        if(r.action()==null || value.length()>80) throw new ResponseStatusException(BAD_REQUEST);
        Long id=r.id();
        String entry;
        if("open".equals(r.action())) {
            if(value.isEmpty()) throw new ResponseStatusException(BAD_REQUEST);
            id=db.queryForObject("INSERT INTO repairs(item) VALUES(?) RETURNING id",Long.class,value);
            entry="Opened";
        } else {
            if(id==null || db.queryForList("SELECT id FROM repairs WHERE id=? AND NOT closed FOR UPDATE",id).isEmpty())
                throw new ResponseStatusException(CONFLICT);
            if("assign".equals(r.action()) && !value.isEmpty()){
                assign(id,value);
                entry="Assigned to "+value;
            } else {
                if(db.queryForObject("SELECT technician FROM repairs WHERE id=?",String.class,id)==null)
                    throw new ResponseStatusException(CONFLICT);
                if("use".equals(r.action())){
                    if(db.update("UPDATE parts SET quantity=quantity-1 WHERE id=1 AND quantity>0")!=1)
                        throw new ResponseStatusException(CONFLICT);
                    entry="Used one kit";
                } else if("close".equals(r.action())){
                    db.update("UPDATE repairs SET closed=true WHERE id=?",id);
                    entry="Closed";
                } else throw new ResponseStatusException(BAD_REQUEST);
            }
        }
        db.update("INSERT INTO history(ticket,entry) VALUES(?,?)",id,entry);
        return list();
    }
}
