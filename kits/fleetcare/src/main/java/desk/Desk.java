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
    record Request(String plate, int mileage, int interval, java.time.LocalDate day, boolean complete){}

    @GetMapping("/api")
    public Object schedule(){
        return db.queryForList("SELECT f.plate, f.mileage, interval_km, serviced+interval_km-f.mileage AS remaining, v.day, v.completed, v.mileage AS reading FROM fleet f JOIN visits v USING(plate) ORDER BY day DESC,plate");
    }

    @Transactional
    @PostMapping("/api")
    public Object book(@RequestBody Request r){
        if(r.plate==null || !r.plate.matches("[A-Z0-9-]{1,16}") || r.day==null ||
           r.mileage<0 || r.mileage>10000000 || r.interval<1 || r.interval>200000)
            throw new ResponseStatusException(BAD_REQUEST);
        if(!r.complete)
            db.update("INSERT INTO fleet VALUES(?, ?,0,?) ON CONFLICT DO NOTHING",r.plate,r.mileage,r.interval);
        if(db.update("UPDATE fleet SET mileage=? WHERE plate=? AND mileage<=? AND interval_km=?",r.mileage,r.plate,r.mileage,r.interval)!=1)
            throw new ResponseStatusException(CONFLICT);
        if(r.complete){
            if(db.update("UPDATE visits SET completed=true,mileage=? WHERE plate=? AND day=? AND NOT completed",r.mileage,r.plate,r.day)!=1)
                throw new ResponseStatusException(CONFLICT);
            db.update("UPDATE fleet SET serviced=mileage WHERE plate=?",r.plate);
        }else if(db.update("INSERT INTO visits(plate,day,mileage) VALUES(?,?,?) ON CONFLICT DO NOTHING",r.plate,r.day,r.mileage)!=1)
            throw new ResponseStatusException(CONFLICT);
        return schedule();
    }
}
