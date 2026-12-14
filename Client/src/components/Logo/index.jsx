import "./Logo.css";
import { useTheme } from "../../context/ThemeContext";

// variant="light": bordo bant gibi koyu zeminler için beyaz logo. Koyu temada varsayılan logo da beyaz yazılıdır.
function Logo({ variant = "default", className = "" }) {
  const { theme } = useTheme();
  const white = variant === "light" || theme === "dark";
  return (
    <img
      src={white ? "/images/betik_beyaz.svg" : "/images/betik.svg"}
      alt="Betik logosu"
      className={`logo${className ? ` ${className}` : ""}`}
      width={40}
      height={40}
    />
  );
}

export default Logo;
