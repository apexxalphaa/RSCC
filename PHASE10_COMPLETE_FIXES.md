# RSCC – Complete Phase 10 Fixes

This repository contains the complete RSCC project with the requested Phase 10 fixes.

## 1. Media storage – 16 MB PER media item

The old implementation stored images/videos as base64 strings inside the single `PublicSiteContent` MongoDB document. MongoDB has a 16 MiB BSON document limit, so the fourth/fifth media item could make the entire document fail.

This build changes public-site media storage to MongoDB GridFS:

- Each image/video is a separate GridFS file.
- The maximum size of one uploaded image/video is 16 MB.
- There is no 16 MB limit across the whole gallery.
- The homepage document stores only small metadata/URLs.
- Gallery and achievements can contain any number of media items subject to available storage.
- Existing legacy base64 media is migrated when the admin saves the website content.
- Hosted video URLs continue to be supported.
- Images are resized client-side before upload.
- Videos are uploaded as binary files, not base64.

### Important deployment requirement

The backend needs the normal MongoDB connection already used by RSCC. GridFS uses two MongoDB collections with the bucket name `rsccPublicMedia`.

## 2. Homepage content

The homepage now consumes the managed content for:

- Academy history & milestones
- Achievements
- Gallery
- Coaching / academy team
- Upcoming events

The public `/public-coaches` page also consumes the managed team content.

The homepage team cards now show the managed name, role, bio and photo instead of always showing hard-coded staff.

## 3. Coach management → homepage

Coach records now support:

- Name
- Specialty / public role
- Public bio
- Photo
- Phone
- Email
- Active/inactive status

Creating, editing or deleting a coach synchronizes the public team section.

The Website Content screen can additionally create manual public members and classify them as:

- Coach
- Player
- Staff

So a player/team member can have a public name, role, bio and photo without changing the player database.

## 4. Admin player deletion

Administrators now have a Delete action directly on the Players screen.

Deleting a player:

1. Deletes the Player record.
2. Deletes the linked player/viewer login when it is safe to do so.
3. Never deletes an administrator or coach account.

A confirmation is shown before deletion.

## 5. Bootstrap administrator

The backend creates/repairs:

- Email: `admin@rscc.com`
- Password: set via `ADMIN_BOOTSTRAP_PASSWORD` (dev fallback only outside production)

Environment variables can override these values:

- `ADMIN_BOOTSTRAP_EMAIL`
- `ADMIN_BOOTSTRAP_PASSWORD`

The bootstrap account is marked internally with `bootstrapAdmin`, so normal user passwords are not overwritten.

If the account was previously created incorrectly as a normal player account, the server repairs it on startup.

## 6. Mobile sidebar

The mobile sidebar uses its own full-height scrolling container with:

- `100dvh`
- touch scrolling
- overscroll containment
- internal overflow scrolling
- safe-area bottom padding

This avoids the Android Chrome nested fixed-sidebar scrolling issue.

## 7. Validation

Empty temporary achievement cards are filtered before saving, preventing errors such as:

`achievements.0.title: Path 'title' is required`

The backend also supplies a safe title for an achievement that contains media but has no title.

## 8. Deployment

From the repository root:

```bash
npm install
cd apps/backend
npm install
npm start
```

For the frontend:

```bash
cd apps/frontend
npm install
npm run build
```

For Render/Vercel, redeploy both services after pushing this build.

If the backend is deployed separately, make sure the frontend's `VITE_API_URL` points to the backend `/api/v1` URL.

## 9. Media upload endpoint

Authenticated admin/coach:

`POST /api/v1/public-content/media`

The request body is the raw binary image/video.

Maximum body size: 16 MiB per request/media item.

Public media:

`GET /api/v1/public-content/media/:id`

No authentication is required for public homepage media.

## 10. Why GridFS was used

Do not move the media back into the `PublicSiteContent` document. Even if each file is individually small, a collection of base64 strings eventually hits MongoDB's per-document BSON limit.

GridFS keeps each media file independent, which is the required architecture for the "16 MB per media item, not overall" requirement.
