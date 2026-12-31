import React, { useEffect, useRef, useState } from 'react';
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
  CalendarMonth,
  VpnKey 
} from '@mui/icons-material';

// --- GRAPHQL & UTILS ---
import { REGISTER_AND_LOGIN, SEND_REGISTRATION_CODE } from '../../../graphql/mutations/user';

import BirthDateField from '../../../components/Packages/BirthDateField';
import PasswordStrengthIndicator from '../../../components/UI/PasswordStrengthIndicator';
import { birthDateError } from '../../../utils/birthDate';
import { validatePassword } from '../../../utils/PasswordValidation';

// --- UI KIT IMPORTS ---
import { Typography } from '../../../components/UI/Typography';
import { Button } from '../../../components/UI/Button';
import { Input } from '../../../components/UI/Input';
import UsernameField from '../../../components/Auth/UsernameField';
import { normalizeUsername } from '../../../utils/username';
import { Container } from '../../../components/UI/Container';
import { GOOGLE_LOGIN_ENABLED } from '../../../config/integrations';

import '../AuthPages.css';
import { MainLayout } from '../../../components/Layout/MainLayout';

import GoogleSignInButton from '../../../components/Auth/GoogleSignInButton';
import { googleLoginNonce } from '../../../utils/googleLoginNonce';
import AuthQuotePanel from '../../../components/Auth/AuthQuotePanel';
import TermsDialog from '../../../components/Auth/TermsDialog';
import { PasswordInput } from '../../../components/UI/PasswordInput';

// Visual order of the account form; validation lists and focuses errors in this order.
const FIELD_ORDER = ['fullName', 'username', 'email', 'password', 'birthDate', 'terms'];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function registrationErrors(formData, termsAccepted) {
  const errors = {};
  if (formData.fullName.trim().length < 2) errors.fullName = 'Tam adını yaz.';
  if (formData.username.trim().length < 3) errors.username = 'En az 3 karakterlik bir kullanıcı adı seç.';
  if (!EMAIL_PATTERN.test(formData.email.trim())) errors.email = 'Geçerli bir e-posta adresi yaz.';
  if (!validatePassword(formData.password).isValid) errors.password = 'Şifreniz gereken koşulları sağlamıyor.';
  const birthDate = birthDateError(formData.birthDate);
  if (birthDate) errors.birthDate = birthDate;
  if (!termsAccepted) errors.terms = 'Devam etmek için kullanım koşullarını okuyup kabul et.';
  return errors;
}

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
    birthDate: '',
  });

  const [termsAccepted, setTermsAccepted] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [usernameState, setUsernameState] = useState('idle');
  const formRef = useRef(null);
  const noticeRef = useRef(null);
  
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
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
    if (fieldErrors[name]) setFieldErrors(previous => ({ ...previous, [name]: undefined }));
  };

  // Errors above the fold went unnoticed in testing: bring the first one into view and focus it.
  const focusField = name => {
    const field = formRef.current?.querySelector(`[data-field="${name}"]`);
    if (!field) return;
    field.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    (field.querySelector('input') || field).focus({ preventScroll: true });
  };
  const showNotice = message => {
    setCustomError(message);
    requestAnimationFrame(() => {
      noticeRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      noticeRef.current?.focus({ preventScroll: true });
    });
  };
  const acceptTerms = () => {
    setTermsAccepted(true);
    setTermsOpen(false);
    setFieldErrors(previous => ({ ...previous, terms: undefined }));
  };

  // 1. ADIM: E-posta Gönderme
  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setCustomError(''); // Yeni istek öncesi eski hataları temizle

    const errors = registrationErrors(formData, termsAccepted);
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      requestAnimationFrame(() => focusField(FIELD_ORDER.find(name => errors[name])));
      return;
    }
    if (usernameState === 'unavailable') {
      setFieldErrors({ username: 'Lütfen kullanılabilir bir kullanıcı adı seç.' });
      requestAnimationFrame(() => focusField('username'));
      return;
    }

    try {
      const res = await sendCode({ 
        variables: { email: formData.email.trim(), username: normalizeUsername(formData.username) } 
      });
      
      const result = res.data.sendRegistrationCode;

      // Backend 200 (başarılı) döndüyse 2. adıma geç
      if (result.code === 200) {
        setStep(2);
        setResendCooldown(60);
      } else {
        // Backend 400 (hata) döndüyse mesajı ekrana yazdır
        showNotice(result.message);
      }
    } catch (err) {
      // GraphQL isteği hiç gidemezse (örn. internet kopukluğu)
      showNotice(err.networkError ? 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edip yeniden deneyin.' : err.message);
    }
  };

  // 2. ADIM: Kod Onayı ve Gerçek Kayıt
  const handleVerifySubmit = async (e) => {
    e.preventDefault();
    setCustomError('');

    try {
      const res = await register({ 
        variables: { ...formData, fullName: formData.fullName.trim(), email: formData.email.trim(), username: normalizeUsername(formData.username), code: verificationCode } 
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
        showNotice(result.message);
      }
    } catch (err) {
      setCustomError(err.networkError ? 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edip yeniden deneyin.' : err.message);
    }
  };

  const resendCode = async () => {
    setCustomError('');
    try {
      const { data } = await sendCode({ variables: { email: formData.email.trim(), username: normalizeUsername(formData.username) } });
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
                  : `${formData.email.trim()} adresine gönderilen kodu girin.`}
              </Typography>
            </div>

            {/* HATA MESAJLARI (Backend Custom Error VEYA GraphQL Network Error) */}
            {step === 1 && FIELD_ORDER.some(name => fieldErrors[name]) && (
              <div className="ui-notice ui-notice--error auth-error-summary" role="alert">
                <strong>Hesabı oluşturmak için şunları düzelt:</strong>
                <ul>{FIELD_ORDER.filter(name => fieldErrors[name]).map(name => (
                  <li key={name}><button type="button" onClick={() => focusField(name)}>{fieldErrors[name]}</button></li>
                ))}</ul>
              </div>
            )}
            {(codeError || regError || customError) && (
              <div ref={noticeRef} tabIndex={-1} className="ui-notice ui-notice--error" role="alert">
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
              <form ref={formRef} onSubmit={handleRegisterSubmit} className="auth-form" noValidate>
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
                {GOOGLE_LOGIN_ENABLED && <GoogleSignInButton nonce={googleNonce} text="signup_with"
                  onError={() => setCustomError("Google penceresi açılamadı veya iptal edildi.")} />}

                {GOOGLE_LOGIN_ENABLED && <div className="auth-divider">
                    <span className="divider-text">VEYA E-POSTA İLE</span>
                </div>}

                <p className="auth-required-note"><span aria-hidden="true">*</span> işaretli alanlar zorunludur.</p>
                <div className="form-row">
                  <div data-field="fullName">
                    <Input 
                      label="Tam Adınız" 
                      name="fullName" 
                      value={formData.fullName} 
                      onChange={handleChange} 
                      icon={<Person fontSize="small" />} 
                      error={fieldErrors.fullName}
                      aria-invalid={Boolean(fieldErrors.fullName)}
                      autoComplete="name"
                      required 
                      disabled={codeLoading} 
                    />
                  </div>
                  <div data-field="username">
                    <UsernameField
                      label="Kullanıcı Adı"
                      value={formData.username}
                      onChange={username => {
                        setFormData(current => ({ ...current, username }));
                        if (fieldErrors.username) setFieldErrors(previous => ({ ...previous, username: undefined }));
                      }}
                      fullName={formData.fullName}
                      icon={<AlternateEmail fontSize="small" />}
                      disabled={codeLoading}
                      onStatusChange={setUsernameState}
                    />
                    {fieldErrors.username && <span className="input-error-message">{fieldErrors.username}</span>}
                  </div>
                </div>
                <div data-field="email">
                  <Input 
                    label="E-Posta" 
                    name="email" 
                    type="email" 
                    value={formData.email} 
                    onChange={handleChange} 
                    icon={<Email fontSize="small" />} 
                    error={fieldErrors.email}
                    aria-invalid={Boolean(fieldErrors.email)}
                    autoComplete="email"
                    required 
                    disabled={codeLoading} 
                  />
                </div>
                <div data-field="password">
                  <PasswordInput 
                    label="Şifre" 
                    name="password" 
                    value={formData.password} 
                    onChange={handleChange} 
                    icon={<Lock fontSize="small" />} 
                    error={fieldErrors.password}
                    aria-invalid={Boolean(fieldErrors.password)}
                    autoComplete="new-password"
                    required 
                    disabled={codeLoading} 
                  />
                  <PasswordStrengthIndicator password={formData.password} />
                </div>
                <div data-field="birthDate">
                  <BirthDateField value={formData.birthDate} onChange={handleChange} icon={<CalendarMonth fontSize="small" />} error={fieldErrors.birthDate}
                    aria-invalid={Boolean(fieldErrors.birthDate)} disabled={codeLoading} />
                </div>
                
                <div className={`terms-wrapper ${fieldErrors.terms ? 'terms-wrapper--invalid' : ''}`} data-field="terms">
                  <input 
                    type="checkbox" 
                    id="terms" 
                    className="terms-checkbox"
                    checked={termsAccepted} 
                    // Ticking opens the text; only "Okudum, kabul ediyorum" in the dialog sets it.
                    onChange={(e) => { if (e.target.checked) setTermsOpen(true); else setTermsAccepted(false); }}
                    aria-invalid={Boolean(fieldErrors.terms)}
                    aria-describedby={fieldErrors.terms ? 'terms-error' : undefined}
                    required 
                  />
                  <label htmlFor="terms" className="terms-label">
                    Kullanım Koşulları’nı okudum ve kabul ediyorum. <span className="required-mark" aria-hidden="true">*</span>
                  </label>
                  <button type="button" className="ui-text-link terms-open" onClick={() => setTermsOpen(true)}>Metni oku</button>
                  {fieldErrors.terms && <span id="terms-error" className="input-error-message">{fieldErrors.terms}</span>}
                </div>
                {termsOpen && <TermsDialog onAccept={acceptTerms} onClose={() => setTermsOpen(false)} />}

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
