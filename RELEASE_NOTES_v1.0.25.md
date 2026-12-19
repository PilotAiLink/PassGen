# PassGen Secrets Vault v1.0.25

- Fixed desktop Google sign-in from the vault header to use the external browser desktop login flow instead of redirecting the app window.
- Hid the vault sign-in action for premium users after their license is synced.
- Added the `passgen://` protocol declaration to the Microsoft Store AppX manifest so desktop login callbacks can return to the app.
