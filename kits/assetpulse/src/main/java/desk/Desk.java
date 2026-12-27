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
    record Request(Long asset,String label,long cost,int months,boolean retire){}

    static java.util.List<Long> depreciation(long cost,int months){
        return java.util.stream.IntStream.rangeClosed(1,months)
            .mapToObj(month->cost-cost*month/months).toList();
    }

    @GetMapping("/api")
    public Map<String,Object> list(){
        var assets=db.queryForList("SELECT * FROM equipment ORDER BY id DESC");
        for(var asset:assets)
            asset.put("schedule",depreciation((Long)asset.get("cost"),(Integer)asset.get("months")));
        return Map.of("assets",assets,"history",db.queryForList("SELECT * FROM events ORDER BY id DESC"));
    }

    @Transactional
    @PostMapping("/api")
    public Map<String,Object> submit(@RequestBody Request r){
        if(!r.retire() && (r.label()==null||r.label().isBlank()||r.label().length()>120))
            throw new ResponseStatusException(BAD_REQUEST);
        if(r.asset()==null){
            if(r.retire()||r.months()<1||r.months()>240||r.cost()<1||r.cost()>10000000000L)
                throw new ResponseStatusException(BAD_REQUEST);
            db.update("INSERT INTO equipment(label,cost,months) VALUES(?,?,?)",r.label(),r.cost(),r.months());
        }else{
            if(db.update("UPDATE equipment SET retired=? WHERE id=? AND NOT retired",r.retire(),r.asset())!=1)
                throw new ResponseStatusException(CONFLICT);
            db.update("INSERT INTO events(asset,note) VALUES(?,?)",r.asset(),r.retire()?"Retired":"Service - "+r.label());
        }
        return list();
    }
}
