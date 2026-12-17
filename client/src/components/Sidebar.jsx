import { useContext } from "react";
import { Link } from "react-router-dom";
import { UserContext } from "../context/UserContext";
import { LogOut, UserRound } from "lucide-react";

export default function Sidebar({ onClose }) {

    const { logout, user } = useContext(UserContext);

    // Closes the mobile navigation drawer when provided (no-op on desktop).
    const closeNav = onClose ?? (() => {});

    return (
        <div className="sidebar">
            <h1>Inventory Management System</h1>
            <div className="sidebar-content">
                <nav aria-label="Main navigation">
                    <Link to="/" onClick={closeNav}>Dashboard</Link>
                    <Link to="/products" onClick={closeNav}>Products</Link>
                    <Link to="/transactions" onClick={closeNav}>Transactions</Link>
                    <Link onClick={closeNav}>Orders</Link>
                </nav>
            </div><button className="logout-btn" onClick={() => {
                closeNav();
                logout();
            }}>
                <div>
                    <div className="user-logo">
                        <UserRound size={20} color="black" />
                    </div>

                </div>
                <div style={{textAlign: 'start'}}>
                    <p style={{padding: '0%'}}>{user}</p>
                    <p style={{fontSize:'10px'}}>Admin</p>
                </div>
                <div className="logout-logo">
                    <LogOut size={20} aria-hidden="true" />
                </div>
            </button>
        </div>
    );
}