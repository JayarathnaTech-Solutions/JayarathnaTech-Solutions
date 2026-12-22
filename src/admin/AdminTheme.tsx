import { Outlet } from 'react-router'
import './admin.css'

const GENERAL_SANS_URL = 'https://api.fontshare.com/v2/css?f[]=general-sans@400,500,600,700&display=swap'

// Wraps every admin route, sign-in included. The font loads here and not in
// index.html so visitors to the public site never download it.
export const AdminTheme = () => (
    <div className="admin-theme">
        <link rel="stylesheet" href={GENERAL_SANS_URL} />
        <Outlet />
    </div>
)
