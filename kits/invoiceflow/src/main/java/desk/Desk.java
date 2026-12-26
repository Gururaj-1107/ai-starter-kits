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
    record Line(String label,int qty,int cents){}
    record Request(String client,java.util.List<Line> lines,Long invoice,long amount){}

    void payment(long invoice,long amount){
        if(amount<=0 || db.update("UPDATE invoices SET paid=paid+? WHERE id=? AND total-paid>=?",amount,invoice,amount)!=1)
            throw new ResponseStatusException(CONFLICT);
        db.update("INSERT INTO payments(invoice,amount) VALUES(?,?)",invoice,amount);
    }

    @GetMapping("/api")
    public Map<String,Object> list(){
        return Map.of("invoices",db.queryForList("SELECT *,total-paid AS balance FROM invoices ORDER BY id DESC"),
            "items",db.queryForList("SELECT * FROM items"),
            "payments",db.queryForList("SELECT * FROM payments ORDER BY stamp DESC"));
    }

    @Transactional
    @PostMapping("/api")
    public Map<String,Object> submit(@RequestBody Request r){
        if(r.invoice()!=null)payment(r.invoice(),r.amount());
        else{
            if(r.client()==null||r.client().isBlank()||r.client().length()>80||r.lines()==null||r.lines().isEmpty()||r.lines().size()>50)
                throw new ResponseStatusException(BAD_REQUEST);
            long total=0;
            for(Line line:r.lines()){
                if(line==null||line.label()==null||line.label().isBlank()||line.label().length()>100||
                    line.qty()<1||line.qty()>10000||line.cents()<1||line.cents()>10000000)
                    throw new ResponseStatusException(BAD_REQUEST);
                total+=(long)line.qty()*line.cents();
            }
            Long id=db.queryForObject("INSERT INTO invoices(client,total) VALUES(?,?) RETURNING id",Long.class,r.client(),total);
            for(Line line:r.lines())
                db.update("INSERT INTO items VALUES(?,?,?,?)",id,line.label(),line.qty(),line.cents());
        }
        return list();
    }
}
