import React, { useEffect, useState } from 'react';
import { useMutation } from '@apollo/client';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { authReturnTo, finishRegistrationIntent, registrationUrl, rememberAuthReturnTo } from '../../../utils/registrationIntent';
import { 
  Person, 
  Email, 
  Lock, 
  HowToReg, 
  AlternateEmail,
  VpnKey 
} from '@mui/icons-material';

// --- GRAPHQL & UTILS ---
import { REGISTER_AND_LOGIN, SEND_REGISTRATION_CODE } from '../../../graphql/mutations/user';

import PasswordStrengthIndicator from '../../../components/UI/PasswordStrengthIndicator';
import { validatePassword } from '../../../utils/PasswordValidation';

// --- UI KIT IMPORTS ---
import { Typography } from '../../../components/UI/Typography';
import { Button } from '../../../components/UI/Button';
import { Input } from '../../../components/UI/Input';
import UsernameField from '../../../components/Auth/UsernameField';
import { normalizeUsername } from '../../../utils/username';
import { Container } from '../../../components/UI/Container';
import { GoogleLogin } from '@react-oauth/google';
import { GOOGLE_LOGIN_ENABLED } from '../../../config/integrations';

import '../AuthPages.css';
import { MainLayout } from '../../../components/Layout/MainLayout';

import { GOOGLE_LOGIN_URI } from '../../../config/api';
import { googleLoginNonce } from '../../../utils/googleLoginNonce';
import AuthQuotePanel from '../../../components/Auth/AuthQuotePanel';

const RegisterPage = () => {
  const [googleNonce] = useState(googleLoginNonce);
  const navigate = useNavigate();
  const { login } = useAuth();
  const { search } = useLocation();
  useEffect(() => { rememberAuthReturnTo(search); }, [search]);
  
  // --- STATE'LER ---
  const [step, setStep] = useState(1); // 1: Form, 2: Doğrulama
  const [verificationCode, setVerificationCode] = useState('');
  const [formData, setFormData] = useState({
    username: '',
    fullName: '',
    email: '',
    password: '',
  });

  const [termsAccepted, setTermsAccepted] = useState(false);
  const [usernameState, setUsernameState] = useState('idle');
  
  // Backend'den dönen özel { code, message } yanıtlarını tutmak için
  const [customError, setCustomError] = useState('');
  const [customSuccess, setCustomSuccess] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  useEffect(() => {
    if (!resendCooldown) return undefined;
    const timer = setTimeout(() => setResendCooldown(value => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  // --- MUTATION'LAR ---
  const [sendCode, { loading: codeLoading, error: codeError }] = useMutation(SEND_REGISTRATION_CODE);
  const [register, { loading: regLoading, error: regError }] = useMutation(REGISTER_AND_LOGIN);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  // 1. ADIM: E-posta Gönderme
  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setCustomError(''); // Yeni istek öncesi eski hataları temizle

    if (!termsAccepted) return alert("Lütfen kullanım koşullarını kabul edin.");

    if (usernameState === 'unavailable') {
      setCustomError('Lütfen kullanılabilir bir kullanıcı adı seç.');
      return;
    }

    // Şifre validasyonu
    const { isValid } = validatePassword(formData.password);
    if (!isValid) {
      setCustomError("Şifreniz gereken koşulları sağlamıyor.");
      return;
    }

    try {
      const res = await sendCode({ 
        variables: { email: formData.email, username: normalizeUsername(formData.username) } 
      });
      
      const result = res.data.sendRegistrationCode;

      // Backend 200 (başarılı) döndüyse 2. adıma geç
      if (result.code === 200) {
        setStep(2);
        setResendCooldown(60);
      } else {
        // Backend 400 (hata) döndüyse mesajı ekrana yazdır
        setCustomError(result.message);
      }
    } catch (err) {
      // GraphQL isteği hiç gidemezse (örn. internet kopukluğu)
      setCustomError(err.networkError ? 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edip yeniden deneyin.' : err.message);
    }
  };

  // 2. ADIM: Kod Onayı ve Gerçek Kayıt
  const handleVerifySubmit = async (e) => {
    e.preventDefault();
    setCustomError('');

    try {
      const res = await register({ 
        variables: { ...formData, username: normalizeUsername(formData.username), code: verificationCode } 
      });
      
      const result = res.data.registerAndLogin;

      if (result.code === 200) {
        // Kayıt başarılıysa başarı mesajını göster ve giriş sayfasına at
        setCustomSuccess(result.message);
        if (result.token && result.user) {
          login(result.token, result.user.id, result.user);
          navigate(finishRegistrationIntent({ userId: result.user.id, isNewAccount: true, search }), { replace: true });
        }
      } else {
        // Geçersiz kod vb. durumlarda hatayı ekrana bas
        setCustomError(result.message);
      }
    } catch (err) {
      setCustomError(err.networkError ? 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edip yeniden deneyin.' : err.message);
    }
  };

  const resendCode = async () => {
    setCustomError('');
    try {
      const { data } = await sendCode({ variables: { email: formData.email, username: normalizeUsername(formData.username) } });
      if (data?.sendRegistrationCode?.code !== 200) throw new Error(data?.sendRegistrationCode?.message || 'Kod gönderilemedi.');
      setVerificationCode('');
      setResendCooldown(60);
    } catch (error) { setCustomError(error.networkError ? 'Sunucuya ulaşılamadı. Lütfen yeniden deneyin.' : error.message); }
  };

  return (
    <MainLayout>
      <div className="auth-page-wrapper">
        <Container maxWidth="6xl" className="auth-stage open-book-shell">
          <AuthQuotePanel variant="register" />
          <div className="auth-card ruled-paper">
            
            <div className="auth-header">
              <div className="auth-icon-circle">
                <HowToReg fontSize="large" />
              </div>
              <Typography variant="h3" weight="bold" className="text-center mb-2">
                {step === 1 ? "Yeni Hesap Oluştur" : "E-postanı Doğrula"}
              </Typography>
              <Typography variant="body" color="muted" className="text-center">
                {step === 1 
                  ? "Betik ailesine katılmak için bilgilerinizi girin" 
                  : `${formData.email} adresine gönderilen kodu girin.`}
              </Typography>
            </div>

            {/* HATA MESAJLARI (Backend Custom Error VEYA GraphQL Network Error) */}
            {(codeError || regError || customError) && (
              <div className="ui-notice ui-notice--error" role="alert">
                <Typography variant="small" color="danger">
                  {customError || codeError?.message || regError?.message || "Bir sorun oluştu."}
                </Typography>
              </div>
            )}

            {/* BAŞARI MESAJI */}
            {customSuccess && (
              <div className="ui-notice ui-notice--success" role="status">
                <Typography variant="body">
                  {customSuccess} Yönlendiriliyorsunuz...
                </Typography>
              </div>
            )}
            {customSuccess && <Link className="ui-text-link" to={registrationUrl('login', { returnTo: authReturnTo(search) })}>Hesabın oluşturuldu — Giriş yaparak devam et</Link>}

            {/* --- ADIM 1: KAYIT FORMU --- */}
            {step === 1 && (
              <form onSubmit={handleRegisterSubmit} className="auth-form">
                {/* DÜZELTME: Google butonu ve "VEYA E-POSTA İLE" ayırıcısı
                    önceden yanlışlıkla .form-row (2 sütunlu grid) içindeydi.
                    Bu yüzden CSS Grid onları da otomatik olarak sütunlara
                    yerleştiriyordu: 1. satır [Google | Ayırıcı],
                    2. satır [Tam Adınız | Kullanıcı Adı]. Ayırıcı metni
                    2 satıra sarınca o satırın yüksekliği değişiyor ve
                    Tam Adınız / Kullanıcı Adı farklı hizalarda başlıyordu.
                    Artık form-row SADECE gerçekten yan yana olması gereken
                    iki input'u sarmalıyor; Google butonu ve ayırıcı kendi
                    tam genişlikte satırlarında. */}
                {GOOGLE_LOGIN_ENABLED && <div className="google-auth-wrapper mb-4">
                  {/* ux_mode="redirect": popup + postMessage yerine gerçek sayfa
                      yönlendirmesi kullanır (COOP sorununu tamamen ortadan
                      kaldırır). useOneTap kaldırıldı — o da iframe/postMessage
                      tabanlı olduğu için aynı türde sorunlara açıktı. */}
                  {googleNonce ? <GoogleLogin locale="tr"
                      nonce={googleNonce}
                      ux_mode="redirect"
                      login_uri={GOOGLE_LOGIN_URI}
                      onError={() => setCustomError("Google penceresi açılamadı veya iptal edildi.")}
                  /> : <p role="status">Tarayıcı oturum depolaması kapalı. E-posta ile devam edebilirsiniz.</p>}
                </div>}

                {GOOGLE_LOGIN_ENABLED && <div className="auth-divider">
                    <span className="divider-text">VEYA E-POSTA İLE</span>
                </div>}

                <div className="form-row">
                  <Input 
                    label="Tam Adınız" 
                    name="fullName" 
                    value={formData.fullName} 
                    onChange={handleChange} 
                    icon={<Person fontSize="small" />} 
                    required 
                    disabled={codeLoading} 
                  />
                  <UsernameField
                    label="Kullanıcı Adı"
                    value={formData.username}
                    onChange={username => setFormData(current => ({ ...current, username }))}
                    fullName={formData.fullName}
                    icon={<AlternateEmail fontSize="small" />}
                    disabled={codeLoading}
                    onStatusChange={setUsernameState}
                  />
                </div>
                <Input 
                  label="E-Posta" 
                  name="email" 
                  type="email" 
                  value={formData.email} 
                  onChange={handleChange} 
                  icon={<Email fontSize="small" />} 
                  required 
                  disabled={codeLoading} 
                />
                <Input 
                  label="Şifre" 
                  name="password" 
                  type="password" 
                  value={formData.password} 
                  onChange={handleChange} 
                  icon={<Lock fontSize="small" />} 
                  required 
                  disabled={codeLoading} 
                />
                <PasswordStrengthIndicator password={formData.password} />
                
                <div className="terms-wrapper">
                  <input 
                    type="checkbox" 
                    id="terms" 
                    className="terms-checkbox"
                    checked={termsAccepted} 
                    onChange={(e) => setTermsAccepted(e.target.checked)} 
                    required 
                  />
                  <label htmlFor="terms" className="terms-label">
                    <Link to="/kullanim-kosullari" className="ui-text-link">Kullanım Koşulları</Link>'nı kabul ediyorum.
                  </label>
                </div>

                <Button 
                  type="submit" 
                  variant="primary" 
                  size="large" 
                  isLoading={codeLoading} 
                  className="w-full"
                >
                  Doğrulama Kodu Gönder
                </Button>
              </form>
            )}

            {/* --- ADIM 2: KOD ONAY FORMU --- */}
            {step === 2 && (
              <form onSubmit={handleVerifySubmit} className="auth-form">
                <Input
                  label="Doğrulama Kodu"
                  name="code"
                  placeholder="000000"
                  value={verificationCode}
                  onChange={(e) => setVerificationCode(e.target.value)}
                  icon={<VpnKey fontSize="small" />}
                  required
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  disabled={regLoading || codeLoading || customSuccess !== ''}
                />
                <Button 
                  type="submit" 
                  variant="primary" 
                  size="large" 
                  isLoading={regLoading} 
                  className="w-full"
                  disabled={codeLoading || customSuccess !== ''}
                >
                  Kayıt İşlemini Tamamla
                </Button>
                <Typography variant="small" color="muted">Kod 10 dakika geçerlidir. E-postanız gelmediyse spam klasörünü de kontrol edin.</Typography>
                <Button type="button" variant="outline" onClick={resendCode} isLoading={codeLoading}
                  disabled={regLoading || resendCooldown > 0 || customSuccess !== ''}>
                  {resendCooldown > 0 ? `Kodu yeniden gönder (${resendCooldown} sn)` : 'Kodu yeniden gönder'}
                </Button>
                <Button 
                  variant="ghost"
                  onClick={() => {
                    setStep(1);
                    setCustomError(''); // Geri dönerken hataları temizle
                  }} 
                  className="w-full auth-secondary-action"
                  disabled={regLoading || codeLoading || customSuccess !== ''}
                >
                  Bilgileri Düzenle
                </Button>
              </form>
            )}

            <div className="auth-footer">
              <Typography variant="body" color="muted">
                Zaten hesabın var mı? <Link to={registrationUrl('login', { returnTo: authReturnTo(search) })} className="ui-text-link">Giriş Yap</Link>
              </Typography>
            </div>
          </div>
        </Container>
      </div>
    </MainLayout>
  );
};

export default RegisterPage;
