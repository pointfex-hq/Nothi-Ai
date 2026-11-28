# Nothi AI — Auth & Role Requirements (Backend Team)

## Root Cause Summary
During debugging of `/admin`, every account in `backend/data/auth.sqlite` (`abedhossain494@gmail.com`, `admin@nothiai.local`, `admin@nothi.ai`) was found to have `role: "user"` because they were created via public self-registration (`POST /api/auth/register`), which always assigns `role: "user"`.

As a result, `POST /api/auth/login` and `GET /api/auth/session` return:
```json
{
  "user": {
    "id": "102474ac-d91e-4f84-bab1-df887e56ce39",
    "username": "admin@nothiai.local",
    "name": "admin",
    "role": "user",
    "status": "active"
  }
}
```
Because `user.role` is `"user"`, the frontend `/admin` guard correctly denies access and backend `/api/admin/*` endpoints return `403 Administrator access is required.`.

## Required Backend Behavior
1. **User Object Contract (`GET /api/auth/session`, `POST /api/auth/login`)**:
   - Return `user.role` as `"admin"` for administrator accounts and `"user"` for standard accounts.
2. **Admin Provisioning**:
   - Set `SUPER_ADMIN_USERNAME` and `SUPER_ADMIN_PASSWORD` (16–128 chars) in `backend/.env` before starting the backend, **or** promote the desired account's `role` to `"admin"` on the backend.
   - Note: `backend/auth.js` (`initializeEnvUsers`) only seeds a Super Admin if `store.getSuperAdmin()` is empty and the username does not already belong to a self-registered `"user"` account.
3. **Final RBAC Authority**:
   - Frontend guards are strictly for UX. The backend must continue enforcing `requireUser` + `user.role === 'admin'` on every `/api/admin/*` route.
