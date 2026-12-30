package desk;

import java.time.LocalDate;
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
    record Inspection(String unit, LocalDate day, int interval, String result) {}

    @GetMapping("/api")
    public Object schedule(){
        return Map.of("history",db.queryForList("""
            SELECT unit, inspected::text AS day, due::text AS due, result
            FROM inspections ORDER BY id DESC
            """),"schedule", db.queryForList("""
            SELECT unit, due::text AS due, CASE WHEN result='fail' THEN 'Hold'
                WHEN due<CURRENT_DATE THEN 'Overdue' ELSE 'Scheduled' END AS status
            FROM (SELECT DISTINCT ON (unit) * FROM inspections ORDER BY unit, inspected DESC) latest
            ORDER BY latest.due, unit
            """));
    }

    @PostMapping("/api")
    @Transactional
    public Object record(@RequestBody Inspection item) {
        if(item.unit()==null || !item.unit().matches("[A-Za-z0-9_-]{1,40}")
                || item.interval()<1 || item.interval()>3650 || item.day()==null
                || item.day().getYear()<1900 || item.day().isAfter(LocalDate.now())
                || !("pass".equals(item.result()) || "fail".equals(item.result())))
            throw new ResponseStatusException(BAD_REQUEST);
        int rows=db.update("""
            INSERT INTO inspections(unit,inspected,due,result)
            VALUES(?,?,?,?) ON CONFLICT DO NOTHING
            """,item.unit(),item.day(),item.day().plusDays(item.interval()),item.result());
        if(rows==0)throw new ResponseStatusException(CONFLICT);
        return schedule();
    }
}
