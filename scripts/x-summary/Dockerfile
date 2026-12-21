ARG BASE
FROM ${BASE}
COPY xPreview.ts xArchive.ts check.mjs patch.mjs /opt/x-summary/
RUN node /opt/x-summary/patch.mjs && node /opt/x-summary/check.mjs
