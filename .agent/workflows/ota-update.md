---
description: How to push an OTA update for Seeker Companion
---
# How to Push an OTA Update

When the user asks to push an OTA (Over-The-Air) update, you should ALWAYS use the `preview` and `production` branches, instead of relying on the default `eas update --auto`.

1. To push the update to both active branches, run the following command:
```bash
npx eas update --branch preview --message "<YOUR_MESSAGE_HERE>"
npx eas update --branch production --message "<YOUR_MESSAGE_HERE>"
```

Or you can use the shortcut command defined in `package.json` that pushes to both:
```bash
npm run ota -- "<YOUR_MESSAGE_HERE>"
```
