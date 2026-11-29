/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "e6f59f459af254db227799a65e472a95"
  }, {
    "url": "pwa-512x512.png",
    "revision": "8cdc5e99e42a06a164fc269a74e61fba"
  }, {
    "url": "pwa-192x192.png",
    "revision": "de987a0dc13cb17566784dfd811de986"
  }, {
    "url": "index.html",
    "revision": "c1f24b9c35fec7d3d360606c553d5dc6"
  }, {
    "url": "icon.svg",
    "revision": "023672199edb268dccaedd194c9099fc"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "7e5c1b2bfaecb8d9a15013250e41115e"
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/web-DONrihC_.js",
    "revision": null
  }, {
    "url": "assets/index-DvNE-SPl.js",
    "revision": null
  }, {
    "url": "assets/index-CmYerWyj.css",
    "revision": null
  }, {
    "url": "assets/App-DHXBdb0Q.js",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "7e5c1b2bfaecb8d9a15013250e41115e"
  }, {
    "url": "icon.svg",
    "revision": "023672199edb268dccaedd194c9099fc"
  }, {
    "url": "pwa-192x192.png",
    "revision": "de987a0dc13cb17566784dfd811de986"
  }, {
    "url": "pwa-512x512.png",
    "revision": "8cdc5e99e42a06a164fc269a74e61fba"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "e6f59f459af254db227799a65e472a95"
  }, {
    "url": "manifest.webmanifest",
    "revision": "a91f17377f9c422fbd1f54d4ee55c46d"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html"), {
    denylist: [/^\/api\//]
  }));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
