# Biotin Feeds editing dashboard

The dashboard is at /editor/. Editors sign in through Cloudflare Access with an email code. Choose a page, make changes, save the draft, and open the preview. Publish from that preview. Product wording on a product page also appears in the home page catalogue and feed finder.

## Set up a review deployment

1. In Cloudflare, open the Pages project connected to this repository. Keep the project root at the repository root and the output directory set to dist. The Pages build processes the functions directory alongside the static site.
2. Create a Cloudflare D1 database for the review environment. In its console, run the SQL in migrations/0001_editable_pages.sql. In Pages project settings, bind it to the **Preview** environment as CONTENT_DB. Use a separate D1 database for production.
3. In Cloudflare Zero Trust, enable the One-time PIN sign-in method. Create a self-hosted Access application covering **both** /editor and /editor/* on the review hostname. Set an Allow policy with the exact approved email address or addresses. Select One-time PIN as the login method. Use the review deployment URL or a nonproduction custom domain supported by your Access configuration.
4. Set the following private environment values on the Pages project in the **Preview** environment. Redeploy the review branch after applying the settings.

| Name | Value |
| --- | --- |
| ACCESS_TEAM_DOMAIN | The Zero Trust team URL, such as https://your-team.cloudflareaccess.com |
| ACCESS_AUD | The audience tag from the matching Access application |
| EDITOR_EMAILS | One or two approved email addresses, comma-separated |

The Pages Function verifies the Access signature, application audience, and editor email on every dashboard, preview, and publishing request.

## Verify before releasing

1. Open /editor/ signed out and confirm Cloudflare requires sign-in. Confirm an unapproved email cannot enter the dashboard.
2. Sign in with the first editor. Save a home page edit, reopen it, and confirm the public page still shows the published version. Open the draft preview on mobile and desktop.
3. Keep a preview open while saving a new draft for its page in a second tab. Confirm publishing from the older preview returns a conflict. Publish from the latest preview and check the public page in a signed-out window.
4. Edit a product name and description in the review environment. Publish it and verify the product page, catalogue and feed finder. Check the catalogue quick view and the product enquiry link.
5. Configure an Access application covering /editor and /editor/* on biotinfeeds.com, and set production environment values and the production D1 binding. Apply the migration to the production database and deploy the reviewed change to the production branch.

To add the client later, add their email to both the production Access policy and EDITOR_EMAILS, then redeploy the Pages project so its environment value takes effect. Keep both lists at a maximum of two accounts.

## Image storage

Create a private R2 Standard bucket for the review environment and bind it in the Pages project's Preview settings as PHOTO_BUCKET. Leave public bucket access disabled. Use a separate private bucket for production.

In the Photos tab, upload one JPG, PNG or WebP up to 5 MB at a time. New and replacement gallery photos include a caption and a description for screen readers. Saving a photo change updates the page's existing draft. Open its preview and publish when ready. Photos for a product also appear in the home page catalogue and feed finder.

Verify that uploads appear in the private preview and stay hidden from the public review site until published. Try adding, replacing and removing a gallery photo. Replace one product photo and check the product page and catalogue. The editor keeps replaced uploads in private storage. Removing a gallery photo from a page takes effect when the draft is published.
