import { html } from "hono/html";

/** All a visitor sees until they sign in. It stands alone, because the app's files need a login too. */
export const signInPage = (problem?: string) =>
  html`<!doctype html>
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="robots" content="noindex" />
        <title>Sign in · Dashboard</title>
        <style>
          :root {
            color-scheme: light dark;
          }
          body {
            margin: 0;
            min-height: 100dvh;
            display: grid;
            place-content: center;
            justify-items: start;
            gap: 1rem;
            padding: 1.5rem;
            box-sizing: border-box;
            font:
              1rem/1.5 system-ui,
              sans-serif;
            background: light-dark(#f3f6f8, #0f1c2a);
            color: light-dark(#12263a, #e9f0f6);
          }
          h1,
          p {
            margin: 0;
          }
          h1 {
            font-size: 1.5rem;
          }
          [role="alert"] {
            color: light-dark(#b3261e, #ff9a8f);
          }
          a {
            padding: 0.625rem 1rem;
            border-radius: 0.375rem;
            background: light-dark(#1c5a94, #7cb4e8);
            color: light-dark(#ffffff, #0b1a28);
            font-weight: 600;
            text-decoration: none;
          }
          a:focus-visible {
            outline: 2px solid;
            outline-color: light-dark(#1c5a94, #7cb4e8);
            outline-offset: 2px;
          }
        </style>
      </head>
      <body>
        <h1>Dashboard</h1>
        ${problem ? html`<p role="alert">${problem}</p>` : ""}
        <a href="/auth/login">Sign in with GitHub</a>
      </body>
    </html>`;
