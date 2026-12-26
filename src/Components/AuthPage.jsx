/* eslint-disable react/prop-types */
import { purchaseName } from "../features/premium/planOffers";

function AuthPage({
  form,
  premiumReturn,
  isRegister,
  isLoading,
  message,
  onChange,
  onForgotPassword,
  onSubmit,
  onSwitchMode,
}) {
  const plan = premiumReturn?.plan || premiumReturn?.focusModule;
  const heading = plan ? purchaseName(plan) : "Premium plans";
  return (
    <main className="quiz-shell auth-shell">
      <section className="auth-panel">
        <div className="auth-copy">
          <p className="eyebrow">{premiumReturn ? heading : "Online Quiz"}</p>
          <h1>{isRegister ? "Create Account" : "Welcome Back"}</h1>
          <p className="hero-text">
            {premiumReturn
              ? "You’ll return to Premium to review your access and current pricing before checkout."
              : isRegister
              ? "Register once, then start your quiz with your name saved for the next visit."
              : "Log in to confirm who is playing and unlock the quiz round."}
          </p>
        </div>

        <form className="auth-form" onSubmit={onSubmit}>
          {isRegister && (
            <label>
              Full name
              <input
                autoComplete="name"
                disabled={isLoading}
                name="name"
                onChange={onChange}
                placeholder="Enter your name"
                type="text"
                value={form.name}
              />
            </label>
          )}

          <label>
            Email
            <input
              autoComplete={isRegister ? "email" : "username"}
              disabled={isLoading}
              name="email"
              onChange={onChange}
              placeholder="Enter your email"
              type="email"
              value={form.email}
            />
          </label>

          <label>
            Password
            <input
              autoComplete={isRegister ? "new-password" : "current-password"}
              disabled={isLoading}
              name="password"
              onChange={onChange}
              placeholder="Enter your password"
              type="password"
              value={form.password}
            />
          </label>

          {isRegister && (
            <label className="email-consent-option">
              <input
                checked={form.dailyChallengeEmailOptIn === true}
                disabled={isLoading}
                name="dailyChallengeEmailOptIn"
                onChange={onChange}
                type="checkbox"
              />
              <span>
                Email me the daily coding challenge. You can unsubscribe at any
                time.
              </span>
            </label>
          )}

          {message && (
            <p className="form-message" role="alert">
              {message}
            </p>
          )}

          <button
            className="primary-action auth-submit"
            disabled={isLoading}
            type="submit"
          >
            <span className="auth-submit-content">
              {isLoading && <span aria-hidden="true" className="button-spinner" />}
              {isLoading
                ? isRegister
                  ? "Registering..."
                  : "Logging in..."
                : isRegister
                  ? "Register"
                  : "Login"}
            </span>
          </button>

          {!isRegister && (
            <button
              className="text-action"
              disabled={isLoading}
              onClick={onForgotPassword}
              type="button"
            >
              Forgot password?
            </button>
          )}

          <button
            className="text-action"
            disabled={isLoading}
            onClick={onSwitchMode}
            type="button"
          >
            {isRegister
              ? "Already have an account? Login"
              : "New user? Create an account"}
          </button>
        </form>
      </section>
    </main>
  );
}

export default AuthPage;
