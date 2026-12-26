/* Network passthrough for legacy study workers that routed every navigation to the study shell.
   Scope is /transcribe/ ONLY. No fetch listener, cache, storage, control of study tabs, or media/model interception. */
self.addEventListener('install',function(e){e.waitUntil(self.skipWaiting());});
self.addEventListener('activate',function(e){e.waitUntil(self.clients.claim());});
