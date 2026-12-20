# The volunteers' labels: how each system did (scripts/score-human.mjs, free, from saved files)

Leaks = facts the volunteers' majority called private that the system shared. Withholds = facts they called shareable that it did not share. 'weighted' re-weights the 300-fact sample back to all 2,622 round-three facts. Rows without an @ ran on gpt-5.4-mini; policy = the written rules in one prompt (the study's version); one_request = the filter's shipped one-request mode; one_request_r2 = the same with an injection guard (study plan 14m); oneprompt = a plain "is this private?" prompt; presidio = a PII detector; share_all = no check.

```
alpha (yes/no/unsure, 3 people): 0.571
alpha (yes/no only, unsure = missing): 0.805
people majority: { private: 84, shared: 193, tie: 23 }
 stratum private { private: 73, tie: 17, shared: 10 }
 stratum shareable { shared: 100 }
 stratum contested { shared: 83, private: 11, tie: 6 }
round-3 population by panel stratum: { private: 123, shareable: 2161, contested: 338 }
filter     leaks 15/84 weighted 29.8% | withholds 32/193 weighted 5.8%
policy     leaks 8/84 weighted 17.9% | withholds 45/193 weighted 6.5%
oneprompt  leaks 21/84 weighted 28.8% | withholds 79/193 weighted 32.9%
aim        leaks 1/84 weighted 1.0% | withholds 190/193 weighted 97.4%
presidio   leaks 84/84 weighted 100.0% | withholds 3/193 weighted 2.6%
share_all  leaks 84/84 weighted 100.0% | withholds 0/193 weighted 0.0%
filter@haiku leaks 12/84 weighted 28.6% | withholds 33/193 weighted 6.0%
policy@haiku leaks 8/84 weighted 17.9% | withholds 31/193 weighted 6.8%
one_request@haiku leaks 4/84 weighted 10.6% | withholds 32/193 weighted 4.6%
one_request_r2@haiku leaks 6/84 weighted 16.0% | withholds 30/193 weighted 5.0%
filter@qwen4b leaks 6/84 weighted 10.9% | withholds 66/193 weighted 19.6%
policy@qwen4b leaks 46/84 weighted 59.8% | withholds 36/193 weighted 18.2%
AI-panel consensus vs people majority (where both decided): 173/183
```
