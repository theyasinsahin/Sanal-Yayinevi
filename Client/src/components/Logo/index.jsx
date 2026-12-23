import "./Logo.css";
import { useTheme } from "../../context/ThemeContext";

// Tam BETİK logosu; emblem yalnızca kurdeleli B harfini gösterir (dar yerler için).
// variant="light": bordo bant gibi koyu zeminler için beyaz logo. Koyu temada varsayılan logo da beyaz yazılıdır.
function Logo({ variant = "default", emblem = false, className = "" }) {
  const { theme } = useTheme();
  const white = variant === "light" || theme === "dark";
  return (
    <img
      src={`/images/logo/${emblem ? "betik-amblem" : "betik-yazi"}${white ? "-beyaz" : ""}.svg`}
      alt="Betik logosu"
      className={`logo${emblem ? " logo--emblem" : ""}${className ? ` ${className}` : ""}`}
      width={emblem ? 23 : 121}
      height={emblem ? 40 : 50}
    />
  );
}

export default Logo;
