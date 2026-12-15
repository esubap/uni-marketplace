# Uni Marketplace

Modern, instant university student-to-student marketplace built with **React + Vite + TypeScript + Tailwind CSS + Supabase** (Auth with Gmail SMTP 6-digit OTP, PostgreSQL + RLS, Storage, and Realtime).

## Key Features
- **Universal University Support**: Any university student can register with a blank, editable University field.
- **Instant SPA Navigation & Back Buttons**: Zero server-roundtrip page reloads; every page includes `Back` and `Home` buttons plus a mobile quick bottom bar.
- **Email + Gmail SMTP 6-Digit OTP Auth & Reset**: Student Login, Student Registration with 6-digit Email OTP verification, Forgot Password with 6-digit OTP reset, and locked `ADMIN` login tab.
- **Show/Hide Password Eye Icons** cleanly built inside all password inputs.
- **Marketplace & Live Chat**: Browse/filter products, upload compressed WebP photos to Supabase Storage, Favorites, Purchase Offers, Real-time Buyer-Seller Chat, Notifications, 3 Languages (`English`, `አማርኛ`, `Afaan Oromoo`), and Light/Dark themes.
- **Full Admin Control (`/admin`)**: Manage all users (roles, activate/suspend/ban), moderate/delete listings, review reports, publish announcements, update Admin password, and view activity logs.
- **Direct Admin Contact**: Telegram (`@esubap`), WhatsApp (`+251903974728`), Instagram (`@esubap`), LinkedIn (`@esubap`), Facebook (`@esubap`), and Gmail (`sesuba21@gmail.com`).

## Database Setup
Run [`supabase/schema.sql`](supabase/schema.sql) inside **Supabase Dashboard -> SQL Editor -> New Query**.
