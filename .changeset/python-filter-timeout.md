---
'@clonaar/filter': patch
---

Python: the plain `Filter` takes a `timeout` (60 seconds by default), like `AsyncFilter`, so a model that hangs cannot hang your app, and it no longer refuses an Indian postcode given as "PIN code 560034".
