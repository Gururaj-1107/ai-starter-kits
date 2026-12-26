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
    record Request(String label,Long grant,long amount){}

    @GetMapping("/api")
    public Map<String,Object> list(){
        return Map.of("funds",db.queryForList("SELECT *,budget-spent AS balance FROM funds ORDER BY id DESC"),
            "expenses",db.queryForList("SELECT * FROM expenses ORDER BY id DESC"));
    }

    @Transactional
    @PostMapping("/api")
    public Map<String,Object> submit(@RequestBody Request r){
        if(r.amount()<=0 || r.amount()>1000000000 || r.label()==null || r.label().isBlank() || r.label().length()>100)
            throw new ResponseStatusException(BAD_REQUEST);
        if(r.grant()==null){
            db.update("INSERT INTO funds(label,budget) VALUES(?,?)",r.label(),r.amount());
        }else{
            if(db.update("UPDATE funds SET spent=spent+? WHERE id=? AND budget-spent>=?",r.amount(),r.grant(),r.amount())!=1)
                throw new ResponseStatusException(CONFLICT);
            db.update("INSERT INTO expenses(fund,label,amount) VALUES(?,?,?)",r.grant(),r.label(),r.amount());
        }
        return list();
    }
}
