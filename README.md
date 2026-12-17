# Negentropy

Order from chaos. Offers from order.

v0.1: upload resume + paste job description, get a match score, answer gap questions, get a tailored CV as PDF.

## Run
1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in `ANTHROPIC_API_KEY` and `ACCESS_CODE`
3. `npm run dev` and open http://localhost:3000

On Vercel, set the same two variables under Environment Variables, then deploy.

## Not built yet
Login, database, payments, DOCX export, rate limiting. The access code is a temporary gate for private testing.
