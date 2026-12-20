---
'@clonaar/filter': patch
---

When the time limit passes before every batch was asked, `onError` now hears it once ("Stopped before asking about N statements"), not only about the request that was cut off. Those statements were already kept private; now a slow model no longer looks like a filter that keeps everything private for no reason. The Python filter does the same.
