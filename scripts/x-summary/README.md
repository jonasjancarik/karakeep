# Upgrading Karakeep with X archive summaries

Read this before changing the Karakeep web image or Compose override. Include `apps/workers/workers/crawler/xThumbnail.ts` in the export and copy it into `guard/`. Verify the thumbnail worker and both public and private list selectors before switching images. Keep the existing browser backend enabled for widget discovery. Stock releases can summarize an X sign-in page even when the import note contains the post. Both automatic and manual summaries must use the archived text. List descriptions must prefer matching archive text even when the scraped description is present. Verify both empty and populated source descriptions and keep all seven list manifests in sync. The X preview must show the official widget, then fall back to oEmbed text and matching archive notes. Verify a photo and video playback in a browser since widget messages can change independently of Karakeep.

In the Compose project, the `x-summary` directory contains the build files, the extractor from `packages/shared/xArchive.ts` and a copy of the check and extractor in `guard/`. The Compose override mounts that directory read-only and runs the check before starting Karakeep. Keep the override, including the guard, when upgrading. Bypassing Compose also bypasses this protection.

1. Back up the Compose files, data and any companion services, verify the backups, and retain the running image and volume for rollback. Use a copy of the data for migrations.
2. Resolve the new official web release to its immutable digest. From the deployment directory run `x-summary/scripts/x-summary/build.sh ghcr.io/karakeep-app/karakeep@sha256:<digest>`. This creates a separate local candidate. It never switches the live service.
3. If the build or checks fail, **stop before replacing the running image**. Release bundles can change their query fields, variable names and file layout. Review the new release, adapt the patch and tests together and rerun them. Do not remove the check to make an upgrade pass. If upstream adds equivalent behavior, verify both paths with the same fixtures before retiring the patch.
4. Test the candidate against the installed guard with `docker run --rm --network none -v "$PWD/x-summary/guard:/opt/x-summary-guard:ro" --entrypoint node IMAGE /opt/x-summary-guard/check.mjs`. For changes to the guard itself, stage and test a separate versioned directory with the candidate and switch the mount with the image. Keep the previous pair for rollback.
5. Set only the web image to the verified local tag, retaining `pull_policy: never`, the startup check and other deployment settings. Inspect the resolved Compose config before activation. Follow the normal migration and health checks, then verify the web API, workers, search, companion services and a representative X summary. Check the preview in both the modal and full page, including a failed X request. Restore the previous image, guard and original volume if verification fails.

Run `node --test scripts/test-x-archive.mjs` locally. The image tests use a synthetic post and no production data, credentials or inference requests. The release adapter targets the 0.36.0 bundle layout. Use a clean committed revision when exporting these files, and record its full SHA in `scripts/x-summary/REVISION` for builds outside Git.

## Installing the check

Export the committed `scripts/x-summary` directory, `packages/shared/xArchive.ts` and `packages/shared-react/xPreview.ts` under `x-summary/`, preserving the directory structure. Copy `check.mjs`, `xPreview.ts` and `xArchive.ts` into `x-summary/guard/`. For a release that uses `/init` as its entrypoint, merge these settings into the web service after verifying the candidate.

```yaml
services:
  web:
    pull_policy: never
    volumes:
      - ./x-summary/guard:/opt/x-summary-guard:ro
    entrypoint:
      - /bin/sh
      - -ec
      - node /opt/x-summary-guard/check.mjs && exec /init
```
