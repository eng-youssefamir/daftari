assetlinks.json (Trusted Web Activity)
1. Serve .well-known/assetlinks.json from the ROOT of the domain, e.g. https://eng-youssefamir.github.io/.well-known/assetlinks.json
   (NOT from /daftari/). On GitHub Pages that means the file goes in the root of the user-site repo eng-youssefamir.github.io.
2. Replace package_name with your TWA package id, e.g. com.example.daftari.
3. Replace the fingerprint with the SHA-256 of the app signing certificate (Play Console > App integrity > App signing key certificate).
4. Verify at https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://YOUR-DOMAIN&relation=delegate_permission/common.handle_all_urls
