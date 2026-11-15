---
name: Website address input
description: URL input behavior for customer web-to-app requests.
---

Customer requests support three address modes: HTTPS by default, HTTP, and a raw IPv4 address normalized to HTTP. Accept domains with or without `www`; private IPv4 addresses are allowed for customer apps intended to run on the same local network.

**Why:** the generated Android WebView loads the website on the customer's device; the API does not fetch website URLs, so local IP addresses are not an API-side SSRF route.

**How to apply:** if future server-side processing starts fetching customer URLs, add SSRF protections to that fetch path without removing device-side private-IP support.
