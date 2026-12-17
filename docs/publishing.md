---
title: Publishing the documentation
---

[Documentation home](guides.md)

# Publishing the documentation

GitHub Pages hosts static websites from a repository. Rocket publishes its landing page from `docs/index.html`. GitHub Pages uses Jekyll to turn the Markdown guides in `docs/` into web pages with the theme in `docs/_config.yml`. Android APKs can be attached separately to GitHub Releases.

## Enable Pages once

1. Commit the site files and push it to the GitHub repository's `main` branch.
2. In the repository on GitHub, open **Settings → Pages**. You need permission to manage the repository's Pages settings.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
4. Choose branch **`main`** and folder **`/docs`**, then click **Save**.
5. Check the repository's **Actions** tab for the Pages build. When it succeeds, use **Visit site** from the Pages settings. Rocket's expected project URL is `https://lucasmartinsvieira.github.io/rocket/`.

You don't need a custom workflow or an Expo build. If the site doesn't appear, check that the docs are on `main` and inspect the Pages build log in **Actions**. See [GitHub's publishing-source guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Preview locally

From the repository root, run:

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory docs
```

Open [localhost:8000](http://localhost:8000) to preview the landing page. To preview the rendered guides and project subpath, follow [GitHub’s Jekyll preview guide](https://docs.github.com/en/pages/setting-up-a-github-pages-site-with-jekyll/testing-your-github-pages-site-locally-with-jekyll) and run `bundle exec jekyll serve --source docs --baseurl /rocket` from the repository root once the GitHub Pages gem is configured. Open [localhost:4000/rocket/](http://localhost:4000/rocket/).

## Update the site

Edit the landing page in `docs/index.html` and its styles and script in `docs/landing/`. To add a screenshot, put the image in `docs/landing/` and replace its comment in `docs/index.html` with an image using the `app-shot` class, descriptive alt text, and the image’s actual width and height. The page places the image next to the feature copy on wider screens.

To add a guide, create a Markdown file with a `title` in its front matter and link it from `docs/guides.md`. GitHub Pages rebuilds the site when these changes reach `main`.

Assume the published site is public. Don't put personal backups, test credentials, signing keys, or private screenshots under `docs/`.
