from pathlib import Path
import json
ROOT=Path(__file__).resolve().parent
domains=sorted(set(x.strip() for x in (ROOT/'domains.txt').read_text().splitlines() if x.strip() and not x.startswith('#')))
assert all('.' in x and '/' not in x for x in domains)
# One request-domain rule per group to keep rule count small and cover subdomains.
rules=[{'id':1,'priority':10,'action':{'type':'block'},'condition':{'requestDomains':domains,'resourceTypes':['main_frame','sub_frame','script','image','stylesheet','font','object','xmlhttprequest','ping','media','websocket','other']}}]
(ROOT/'rules/starter.json').write_text(json.dumps(rules,indent=2)+'\n')
(ROOT/'guard.js').write_text((ROOT/'guard.template.js').read_text().replace('/* DOMAINS */',json.dumps(domains)))
print(f'Built {len(domains)} domains')
