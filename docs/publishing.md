---
title: Publishing the documentation
---

[Documentation home](docs.md)

# Publishing the documentation

GitHub Pages hosts static websites from a repository. Rocket publishes its landing page from `docs/index.html`. GitHub Pages uses Jekyll to render the Markdown guides with the shared layout in `docs/_layouts/guide.html`. Android APKs can be attached separately to GitHub Releases.

## Enable Pages once

1. Commit the site files and push it to the GitHub repository's `main` branch.
2. In the repository on GitHub, open **Settings → Pages**. You need permission to manage the repository's Pages settings.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
4. Choose branch **`main`** and folder **`/docs`**, then click **Save**.
5. Check the repository's **Actions** tab for the Pages build. When it succeeds, use **Visit site** from the Pages settings. Rocket's expected project URL is `https://lucasmartinsvieira.github.io/rocket/`.

You don't need a custom workflow or an Expo build. If the site doesn't appear, check that the docs are on `main` and inspect the Pages build log in **Actions**. See [GitHub's publishing-source guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Preview locally

For a preview with working documentation links, install Ruby and Bundler. From the repository root, install the gems listed in Rocket’s `Gemfile`:

```sh
bundle config set --local path vendor/bundle
bundle install
```

Start the preview server from the repository root:

```sh
bundle exec jekyll serve --source docs --baseurl /rocket --host 127.0.0.1
```

Open [the landing page](http://127.0.0.1:4000/rocket/) or [Docs](http://127.0.0.1:4000/rocket/docs.html). Jekyll generates `docs.html` from `docs/docs.md` and rebuilds when you save changes.

For a quick landing-page-only preview, run:

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory docs
```

Open [localhost:8000](http://localhost:8000). This server serves the source files directly, so links to Jekyll-generated pages return a 404.

## Update the site

Edit the landing page in `docs/index.html` and its styles and script in `docs/landing/`. Keep one `app-shot` image in each feature panel, with descriptive alt text and the image’s actual width and height. Store the images in `docs/landing/screenshots/`. The script groups the screenshots into an interactive stack. Without JavaScript, each screenshot stays with its description.

The Android download section reads the latest GitHub release. When it has a single uploaded APK, the page shows the version, publication date, file size, and a direct download link. If the release information is unavailable or the APK is ambiguous, the button opens the latest release on GitHub.

To add a guide, create a Markdown file with a `title` in its front matter. Add its title and published URL to the matching section in `docs/_data/guides.yml` to list it on the Docs page and in the guide navigation. GitHub Pages rebuilds the site when these changes reach `main`.

Assume the published site is public. Don't put personal backups, test credentials, signing keys, or private screenshots under `docs/`.
