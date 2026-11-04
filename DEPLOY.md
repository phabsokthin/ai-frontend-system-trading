# Next.js Deployment to Netlify (Mac)

## 1. Navigate to your project

```bash
cd "/Users/testing/Documents/Project Testing/ai-frontend-trading-system"
```

## 2. Install dependencies

```bash
npm install
```

## 3. Build your Next.js project

```bash
npm run build
```

## 4. Deploy to Netlify

```bash
netlify deploy --build --prod
```

## 5. Check your deployed website

https://main-system-analysis.netlify.app

---

## Update and redeploy

Whenever you update your code, run:

```bash
cd "/Users/testing/Documents/Project Testing/ai-frontend-trading-system"

npm run build

netlify deploy --build --prod
```

## Check Netlify connection

```bash
netlify status
```

## Login to Netlify

```bash
netlify login
```

## Netlify project information

- **Project:** `main-system-analysis`
- **Deployment:** Direct upload from Mac
- **GitHub:** Not required
- **Production URL:** https://main-system-analysis.netlify.app

> Note: If `MissingBlobsEnvironmentError` appears again, the build may succeed but the upload will fail. The Netlify CLI upload issue must be resolved separately.
