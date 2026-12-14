INSERT INTO pledges(donor,title,quantity) SELECT 'donor','Winter coats',8 WHERE NOT EXISTS(SELECT 1 FROM pledges WHERE donor='donor');
