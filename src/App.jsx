import AssessmentPage from "./Components/AssessmentPage";
import DeveloperEditor from "./Components/DeveloperEditor";
import { CertificatePage } from "./Components/AssessmentCertificates";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import Courses from "./Components/Courses/Course.jsx";
import AboutUs from "./Components/LandingPage/Aboutus.jsx";
import PrivacyPolicy from "./Components/LandingPage/privacyPolicy.jsx";
import ContactUs from "./Components/LandingPage/Contctus.jsx";
import Participates from "./Components/LandingPage/Participate.jsx";
import Compiler from "./Components/LandingPage/Compiler.jsx";
import Problems from "./Components/Problems.jsx";
// import Practice from "./Components/Practice/Practices.jsx";
import Practice from "./Components/Practicesheet.jsx";
import Game from "./Components/Game.jsx";
import StartQuiz1 from "./Components/Quiz/StartQuiz.jsx";
import SEOManager from "./Components/Seomanager.jsx";

import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import AdminLogin from "./Components/AdminLogin";
import AdminPanel from "./Components/AdminPanel";
import AuthPage from "./Components/AuthPage";
import LandingPage from "./Components/LandingPage/LandingPage";
import Quiz from "./Components/Quiz";
import Join from "./Components/LandingPage/join.jsx";
import {
  defaultQuizCategory,
  getQuizCategoryPath,
} from "./Components/QuizCategories";
import ResetPassword from "./Components/ResetPassword";
import UserDetail from "./Components/UserDetail";
import {
  getAllowedPage,
  getQuizCategoryFromPath,
  getRequestedPageFromPath,
  pageRoutes,
} from "./pageRoutes";
import "./App.css";
import Thanks from "./Components/LandingPage/Thanku.jsx";
import Questiondetail from "./Components/Questiondetail.jsx";
import PracticeLearningPath from "./Components/PracticeLearningPath.jsx";
import Problemsheet from "./Components/Problemsheet.jsx";
import LoadingState from "./Components/LoadingState.jsx";
import { clearRecovery, prepareDraftLogout } from "./workspace";
import { notifyProgress } from "./progressSync";
import { apiFetch, readSession } from "./api";
import PremiumPricing from "./features/premium/PremiumPricing.jsx";
import PremiumLibrary from "./features/premium/PremiumLibrary.jsx";
import { purchaseIntent } from "./features/premium/purchaseIntent";

const CodeCompiler = lazy(() => import("./Components/CodeCompiler"));

const legacyKeys = [
  "onlineQuizUsers", "onlineQuizQuestions", "onlineQuizCurrentUser",
  "onlineQuizAdminSession", "onlineQuizAuthToken", "onlineQuizAdminToken",
];
const THEME_KEY = "onlineQuizTheme";

const makeUsername = (name = "", email = "") => {
  const base = name.trim() || email.split("@")[0] || "user";

  return (
    base
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "")
      .slice(0, 18) || "user"
  );
};

const getDefaultStats = () => ({
  totalSolved: 0,
  totalCorrect: 0,
  completedQuizzes: 0,
  bestScore: 0,
  categories: {},
  contest: {
    attempts: 0,
    totalCorrect: 0,
    totalQuestions: 0,
    totalTimeSeconds: 0,
    bestScore: 0,
    bestAvgTimePerQuestion: 0,
  },
  contestByName: {},
});

const defaultContestSettings = {
  contestName: "Weekly Contest",
  contestQuestionCount: 10,
  contestDurationSeconds: 600,
  isScheduled: false,
  startAt: null,
  endAt: null,
  selectedQuestionIds: [],
  showLeaderboardToUsers: false,
};

const defaultQuizSettings = {
  quizName: "Practice Quiz",
  quizQuestionCount: 10,
  quizDurationSeconds: 600,
  selectedQuizQuestionIds: [],
};

const getDefaultResume = (user = {}) => ({
  template: "classic",
  headline: "Frontend learner",
  summary: "Building skills through focused programming quiz practice.",
  skills: "Java, C++, HTML, CSS, JavaScript",
  education: "",
  experience: "",
  projects: "Online Quiz practice dashboard",
  name: user.name || "",
  email: user.email || "",
});

const normalizeUser = (user) => ({
  ...user,
  username: user.username || makeUsername(user.name, user.email),
  dailyChallengeEmailOptIn: user.dailyChallengeEmailOptIn === true,
  stats: {
    ...getDefaultStats(),
    ...(user.stats || {}),
    categories: user.stats?.categories || {},
    contest: {
      ...getDefaultStats().contest,
      ...(user.stats?.contest || {}),
    },
    contestByName: user.stats?.contestByName || {},
  },
  resume: {
    ...getDefaultResume(user),
    ...(user.resume || {}),
  },
});

const getStoredTheme = () => localStorage.getItem(THEME_KEY) || "dark";

function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const premiumReturn = purchaseIntent(location.state);
  const [currentUser, setCurrentUser] = useState(null);
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [sessionError, setSessionError] = useState("");
  const [sessionRetry, setSessionRetry] = useState(0);
  const [signOutError, setSignOutError] = useState("");
  const [users, setUsers] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [theme, setTheme] = useState(getStoredTheme);
  const [remoteDataStatus, setRemoteDataStatus] = useState({
    status: "loading",
    message: "",
  });
  const [remoteDataAttempt, setRemoteDataAttempt] = useState(0);
  const [contestSettings, setContestSettings] = useState(
    defaultContestSettings,
  );
  const [quizSettings, setQuizSettings] = useState(defaultQuizSettings);
  const [form, setForm] = useState({
    name: "",
    email: "",
    otp: "",
    password: "",
    dailyChallengeEmailOptIn: false,
  });
  const [message, setMessage] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const authRequestInFlight = useRef(false);
  const [adminForm, setAdminForm] = useState({ username: "", password: "" });
  const [adminMessage, setAdminMessage] = useState("");
  const [resetStep, setResetStep] = useState("email");
  const [resetRequest, setResetRequest] = useState(null);
  const mode = getAllowedPage(location.pathname, currentUser);
  const adminView = mode === "admin" && isAdminLoggedIn;
  const routeCategory =
    mode === "quiz" ? getQuizCategoryFromPath(location.pathname) : "";

  const goToPage = (page, options = {}) => {
    navigate(pageRoutes[page] || pageRoutes.login, {
      replace: Boolean(options.replace),
      state: options.state,
    });
  };

  const goToQuizCategory = (category, options = {}) => {
    navigate(getQuizCategoryPath(category), {
      replace: Boolean(options.replace),
    });
  };

  const fetchQuestionsFromApi = async () => {
    const response = await apiFetch("/api/questions", { authRole: adminView ? "admin" : "user" });

    if (!response.ok) {
      throw new Error("Unable to load quiz questions. Please try again.");
    }

    const apiQuestions = await response.json();
    if (!Array.isArray(apiQuestions)) {
      throw new Error("The server returned an unexpected questions response.");
    }

    return apiQuestions.map((question) => ({
      ...question,
      category: question.category || defaultQuizCategory,
      section: question.section || "both",
    }));
  };

  const fetchUsersFromApi = async () => {
    const response = await apiFetch("/api/users");

    if (response.status === 401 || response.status === 403) {
      setIsAdminLoggedIn(false);
      setAdminMessage("Your administrator session expired. Please sign in again.");
      return [];
    }
    if (!response.ok) {
      throw new Error("Unable to load user data. Please try again.");
    }

    const apiUsers = await response.json();
    if (!Array.isArray(apiUsers)) {
      throw new Error("The server returned an unexpected users response.");
    }

    return apiUsers.map(normalizeUser);
  };

  const updateForm = (event) => {
    const { checked, name, type, value } = event.target;
    setForm((current) => ({
      ...current,
      [name]: type === "checkbox" ? checked : value,
    }));
    setMessage("");
  };

  const updateAdminForm = (event) => {
    const { name, value } = event.target;

    setAdminForm((current) => ({ ...current, [name]: value }));
    setAdminMessage("");
  };

  const toggleTheme = () => {
    setTheme((current) => {
      const nextTheme = current === "dark" ? "light" : "dark";

      localStorage.setItem(THEME_KEY, nextTheme);
      return nextTheme;
    });
  };

  const getCurrentUserRecord = () =>
    currentUser ? users.find((user) => user.email === currentUser.email) : null;

  useEffect(() => {
    for (const key of legacyKeys) localStorage.removeItem(key);
    const controller = new AbortController();
    setSessionError("");
    readSession(controller.signal).then(session => {
      if (controller.signal.aborted) return;
      setCurrentUser(session.user);
      setIsAdminLoggedIn(session.admin === true);
      setSessionReady(true);
    }).catch(() => {
      if (!controller.signal.aborted) setSessionError("Could not restore your session.");
    });
    return () => controller.abort();
  }, [sessionRetry]);

  useEffect(() => {
    if (!sessionReady) return;
    const requestedMode = getRequestedPageFromPath(location.pathname);

    if (requestedMode !== mode && location.pathname !== pageRoutes[mode]) {
      navigate(pageRoutes[mode], { replace: true });
    }
  }, [sessionReady, currentUser, location.pathname, mode, navigate]);

  useEffect(() => {
    let isCancelled = false;

    if (!sessionReady) return;
    const loadStudent = async () => {
      if (!currentUser?.email) return [];
      const response = await apiFetch("/api/profile");
      if (isCancelled) return [];
      if (response.status === 401 || response.status === 403) {
        setCurrentUser(null);
        return [];
      }
      if (!response.ok) throw new Error("Could not load your verified progress.");
      const profile = await response.json();
      const user = normalizeUser({
        ...profile.user, stats: profile.stats, recentSolved: profile.recentSolved,
        streak: profile.streak, activityDates: profile.activityDates,
      });
      if (!isCancelled && currentUser.email !== user.email) {
        const session = { id: user.id, name: user.name, email: user.email };
        setCurrentUser(session);
      }
      return [user];
    };
    const loadRemoteData = async () => {
      setRemoteDataStatus({ status: "loading", message: "" });

      try {
        const [apiUsers, apiQuestions, apiContestSettings] = await Promise.all([
          adminView ? fetchUsersFromApi() : loadStudent(),
          fetchQuestionsFromApi(),
          fetchContestSettingsFromApi(),
        ]);

        if (!isCancelled) {
          setUsers(apiUsers);
        }

        if (!isCancelled) {
          setQuestions(apiQuestions);
        }

        if (!isCancelled) {
          setContestSettings(apiContestSettings);
          setQuizSettings({ ...defaultQuizSettings, ...apiContestSettings });
          setRemoteDataStatus({ status: "ready", message: "" });
        }
      } catch (error) {
        if (!isCancelled) {
          setRemoteDataStatus({
            status: "error",
            message:
              error?.message ||
              "Unable to load application data. Please try again.",
          });
        }
      }
    };

    loadRemoteData();

    return () => {
      isCancelled = true;
    };
  }, [sessionReady, adminView, remoteDataAttempt, currentUser?.email]);

  const closeAdminPanel = () => {
    const fallbackPage = currentUser ? "quiz" : "login";

    if (window.history.length > 1) {
      navigate(-1);
      return;
    }

    goToPage(fallbackPage, { replace: true });
  };

  const handleAdminLogin = async (event) => {
    event.preventDefault();

    const username = adminForm.username.trim();
    const password = adminForm.password;

    if (!username || !password) {
      setAdminMessage("Please enter admin username and password.");
      return;
    }

    setAuthLoading(true);
    try {
      const response = await apiFetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
        authRole: "admin",
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload.authenticated) {
        setAdminMessage(
          payload.message || "Administrator sign-in could not be completed.",
        );
        return;
      }

      if (!(await readSession()).admin) {
        throw new Error("Admin session unavailable. Check your browser cookie settings.");
      }
      setIsAdminLoggedIn(true);
      setAdminForm({ username: "", password: "" });
      setAdminMessage("");
      goToPage("admin");
    } catch (error) {
      setAdminMessage(
        error?.message || "Unable to connect to server. Please try again.",
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const signOut = async (role) => {
    setSignOutError("");
    try {
      if (role === "user" && !(await prepareDraftLogout(currentUser?.id))) return false;
      const path = role === "admin" ? "/api/admin/logout" : "/api/auth/logout";
      const response = await apiFetch(path, { method: "POST", authRole: role });
      if (!response.ok) throw new Error();
      if (role === "user") notifyProgress();
      return true;
    } catch {
      setSignOutError("Sign-out failed. Your session may still be active. Please try again.");
      return false;
    }
  };

  const logoutAdmin = async () => {
    if (!(await signOut("admin"))) return;
    setIsAdminLoggedIn(false);
    setAdminForm({ username: "", password: "" });
    setAdminMessage("");
    closeAdminPanel();
  };

  const completeAuthentication = async (user) => {
    const normalizedUser = normalizeUser(user);
    const session = await readSession();
    if (session.user?.email !== normalizedUser.email) {
      throw new Error("Session unavailable. Check your browser cookie settings.");
    }
    setIsAdminLoggedIn(false);
    const sessionUser = {
      id: normalizedUser.id,
      name: normalizedUser.name,
      email: normalizedUser.email,
    };
    setUsers([normalizedUser]);
    setCurrentUser(sessionUser);
    setForm(previous => ({ ...previous, password: "", otp: "" }));
    notifyProgress();
    if (premiumReturn) {
      goToPage("premium", { replace: true, state: premiumReturn });
    } else {
      goToPage("quiz");
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (authRequestInFlight.current) {
      return;
    }

    // Password managers can fill inputs without firing React's change handler.
    const fields = new FormData(event.currentTarget);
    const name = (fields.get("name") || "").trim();
    const email = (fields.get("email") || "").trim().toLowerCase();
    const password = fields.get("password");

    if (!email || !password || (mode === "register" && !name)) {
      setMessage("Please fill in all fields.");
      return;
    }

    authRequestInFlight.current = true;
    setForm(previous => ({ ...previous, name, email, password }));
    setAuthLoading(true);
    setMessage("");

    try {
      if (mode === "register") {
        const response = await apiFetch("/api/users", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            email,
            password,
            dailyChallengeEmailOptIn: form.dailyChallengeEmailOptIn === true,
            username: makeUsername(name, email),
            resume: getDefaultResume({ name, email }),
          }),
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          setMessage(
            response.status >= 500
              ? "Unable to connect to server. Please try again."
              : errorData.message || "Could not create account.",
          );
          return;
        }

        const data = await response.json();
        const registeredUser = data?.user ? normalizeUser(data.user) : null;

        if (!registeredUser?.email || !data?.authenticated) {
          setMessage(
            "Your account was created, but secure sign-in could not be completed. Please log in.",
          );
          return;
        }

        await completeAuthentication(registeredUser);
        return;
      }

      const response = await apiFetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        setMessage(
          response.status >= 500
            ? "Unable to connect to server. Please try again."
            : response.status === 401
              ? "Email or password incorrect. Check your saved login or reset your password below."
              : errorData.message || "Could not log in right now. Please try again.",
        );
        return;
      }

      const data = await response.json();
      const loggedInUser = data?.user ? normalizeUser(data.user) : null;

      if (!loggedInUser?.email || !data?.authenticated) {
        setMessage("The server returned an invalid login response.");
        return;
      }

      await completeAuthentication(loggedInUser);
    } catch (error) {
      setMessage(
        error?.message || "Unable to connect to server. Please try again.",
      );
    } finally {
      authRequestInFlight.current = false;
      setAuthLoading(false);
    }
  };

  const switchMode = () => {
    goToPage(mode === "login" ? "register" : "login", { state: premiumReturn });
    setForm({
      name: "",
      email: "",
      otp: "",
      password: "",
      dailyChallengeEmailOptIn: false,
    });
    setMessage("");
  };

  const openResetPassword = () => {
    goToPage("reset", { state: premiumReturn });
    setResetStep("email");
    setResetRequest(null);
    setForm({
      name: "",
      email: form.email,
      otp: "",
      password: "",
      dailyChallengeEmailOptIn: false,
    });
    setMessage("");
  };

  const handleSendResetOtp = async (event) => {
    event.preventDefault();

    if (authRequestInFlight.current) {
      return;
    }

    const email = form.email.trim().toLowerCase();

    if (!email) {
      setMessage("Please enter your registered email.");
      return;
    }

    authRequestInFlight.current = true;
    setAuthLoading(true);
    setMessage("");
    try {
      const response = await apiFetch("/api/auth/request-password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok && response.status !== 429) {
        setMessage(payload.message || "Could not request a code. Please try again.");
        return;
      }

      const wait = Number(payload.retryAfterSeconds) || 60;
      setResetRequest({ email, resendAt: Date.now() + wait * 1000 });
      setResetStep("otp");
      if (response.ok) {
        setForm(current => ({ ...current, email, otp: "", password: "" }));
      }
      setMessage(response.status === 429
        ? "Please wait before requesting another code. You can still enter an existing code."
        : payload.message || "Check your email for a reset code.");
    } catch (error) {
      setMessage(
        error?.message || "Unable to connect to server. Please try again.",
      );
    } finally {
      authRequestInFlight.current = false;
      setAuthLoading(false);
    }
  };

  const fetchContestSettingsFromApi = async () => {
    const response = await apiFetch("/api/contest-settings");

    if (!response.ok) {
      throw new Error("Unable to load contest settings. Please try again.");
    }

    const settings = await response.json();
    if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
      throw new Error("The server returned an unexpected settings response.");
    }

    return {
      ...defaultContestSettings,
      ...(settings || {}),
    };
  };

  const handleResetPassword = async (event) => {
    event.preventDefault();

    const email = form.email.trim().toLowerCase();
    const otp = form.otp.trim();
    const password = form.password;

    if (!/^\d{6}$/.test(otp) || !password) {
      setMessage("Enter a six-digit code and a new password.");
      return;
    }

    if (!resetRequest || resetRequest.email !== email) {
      setMessage("Please request a new OTP for this email.");
      return;
    }

    if (authRequestInFlight.current) {
      return;
    }

    authRequestInFlight.current = true;
    setAuthLoading(true);
    setMessage("");
    try {
      const response = await apiFetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, otp, password }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        setMessage(response.status === 429 && errorData.retryAfterSeconds
          ? "Too many attempts. Try again in " + errorData.retryAfterSeconds + " seconds."
          : errorData.message || "Could not update password right now.");
        return;
      }

      setResetRequest(null);
      setResetStep("email");
      goToPage("login", { state: premiumReturn });
      setForm({
        name: "",
        email,
        otp: "",
        password: "",
        dailyChallengeEmailOptIn: false,
      });
      setMessage("Password updated. Please log in.");
    } catch (error) {
      setMessage(
        error?.message || "Unable to connect to server. Please try again.",
      );
    } finally {
      authRequestInFlight.current = false;
      setAuthLoading(false);
    }
  };

  const logout = async () => {
    if (!(await signOut("user"))) return;
    clearRecovery();
    setUsers([]);
    setCurrentUser(null);
    goToPage("landing");
    setResetStep("email");
    setResetRequest(null);
    setForm({
      name: "",
      email: "",
      otp: "",
      password: "",
      dailyChallengeEmailOptIn: false,
    });
    setMessage("");
  };

  const beginReauthentication = async (plan) => {
    if (currentUser && !(await signOut("user"))) return;
    clearRecovery();
    setCurrentUser(null);
    setMessage("");
    goToPage("login", { state: purchaseIntent({ ...location.state, plan, returnTo: "premium" }) });
  };

  const saveQuestions = (updatedQuestions) => {
    setQuestions(updatedQuestions);
  };

  const addQuestion = async (question) => {
    const response = await apiFetch("/api/questions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(question),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(
        errorData.message || "Could not save question to database.",
      );
    }

    const updatedQuestions = await fetchQuestionsFromApi();
    saveQuestions(updatedQuestions);
    return updatedQuestions.find(
      (item) =>
        item.question === question.question &&
        item.category === question.category,
    );
  };

  const deleteQuestion = async (questionIdOrIndex) => {
    if (questions.length <= 1) {
      return;
    }

    if (questions.some((item) => item.id === questionIdOrIndex)) {
      const response = await apiFetch(`/api/questions/${questionIdOrIndex}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(
          errorData.message || "Could not delete question. Please try again.",
        );
      }

      const updatedQuestions = await fetchQuestionsFromApi();
      saveQuestions(updatedQuestions);
      return;
    }

    saveQuestions(questions.filter((_, index) => index !== questionIdOrIndex));
  };

  const updateQuestion = async (questionId, updates) => {
    const response = await apiFetch(`/api/questions/${questionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.message || "Could not update question.");
    }

    const updatedQuestions = await fetchQuestionsFromApi();
    saveQuestions(updatedQuestions);
  };

  const updateContestSettings = async (updates) => {
    const response = await apiFetch("/api/contest-settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(
        errorData.message || "Could not update contest settings.",
      );
    }

    const payload = await response.json();
    setContestSettings({
      ...defaultContestSettings,
      ...(payload.settings || {}),
    });
  };

  const updateQuizSettings = async (updates) => {
    const response = await apiFetch("/api/contest-settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.message || "Could not update quiz settings.");
    }
    const payload = await response.json();
    setQuizSettings({ ...defaultQuizSettings, ...(payload.settings || {}) });
  };

  const deleteUser = async (email) => {
    const user = users.find((item) => item.email === email);

    if (!user?.id) {
      throw new Error("This account could not be identified. Please refresh.");
    }

    const response = await apiFetch(`/api/users/${user.id}`, {
      method: "DELETE",
      authRole: "admin",
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(
        errorData.message || "Could not delete user. Please try again.",
      );
    }

    setUsers((currentUsers) =>
      currentUsers.filter((item) => item.email !== email),
    );

    if (currentUser?.email === email) {
      logout();
    }
  };

  const updateUser = async (email, changes) => {
    const user = users.find((item) => item.email === email);

    if (!user?.id) {
      throw new Error("This account could not be identified. Please refresh.");
    }

    const response = await apiFetch(`/api/users/${user.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(changes),
      authRole: mode === "admin" ? "admin" : "user",
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(
        errorData.message || "Could not update user. Please try again.",
      );
    }

    const payload = await response.json();
    const savedUser = payload?.user ? normalizeUser(payload.user) : null;

    if (!savedUser?.email) {
      throw new Error("The server returned an unexpected profile response.");
    }

    setUsers((currentUsers) =>
      currentUsers.map((item) => (item.email === email ? savedUser : item)),
    );

    if (currentUser?.email === email && savedUser) {
      const updatedSession = { id: savedUser.id, name: savedUser.name, email: savedUser.email };
      setCurrentUser(updatedSession);
    }
  };

  const recordQuizComplete = (verifiedUser) => {
    setUsers((items) => items.map(item =>
      item.id === verifiedUser.id ? normalizeUser(verifiedUser) : item,
    ));
  };

  const toggleUserBlock = async (email) => {
    const user = users.find((item) => item.email === email);
    const isBlocking = !user?.blocked;

    if (!user?.id) {
      throw new Error("This account could not be identified. Please refresh.");
    }

    const response = await apiFetch(`/api/users/${user.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ blocked: isBlocking }),
      authRole: "admin",
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(
        errorData.message || "Could not update user status. Please try again.",
      );
    }

    setUsers((currentUsers) =>
      currentUsers.map((item) =>
        item.email === email ? { ...item, blocked: isBlocking } : item,
      ),
    );

    if (
      currentUser?.email === email &&
      isBlocking &&
      ["profile", "editProfile", "certificate", "resume"].includes(mode)
    ) {
      goToPage("quiz");
    }
  };

  const renderPage = () => {
    const requiresRemoteData = Boolean(
      currentUser || (mode === "admin" && isAdminLoggedIn),
    );

    if (
      requiresRemoteData &&
      mode !== "Questiondetail" &&
      remoteDataStatus.status !== "ready"
    ) {
      return (
        <main className={`quiz-shell ${theme}-theme`}>
          <LoadingState
            error={
              remoteDataStatus.status === "error"
                ? remoteDataStatus.message
                : ""
            }
            label={
              ["profile", "editProfile", "certificate", "resume"].includes(
                mode,
              )
                ? "Loading profile..."
                : mode === "admin"
                  ? "Loading admin data..."
                  : "Loading dashboard..."
            }
            onRetry={
              remoteDataStatus.status === "error"
                ? () => setRemoteDataAttempt((attempt) => attempt + 1)
                : undefined
            }
            skeleton={
              ["profile", "editProfile", "certificate", "resume"].includes(
                mode,
              )
                ? "profile"
                : "dashboard"
            }
          />
        </main>
      );
    }

    if (mode === "admin") {
      if (!isAdminLoggedIn) {
        return (
          <AdminLogin
            form={adminForm}
            isLoading={authLoading}
            message={adminMessage}
            onBack={closeAdminPanel}
            onChange={updateAdminForm}
            onSubmit={handleAdminLogin}
          />
        );
      }

      return (
        <AdminPanel
          backLabel={currentUser ? "Quiz" : "Login"}
          contestSettings={contestSettings}
          quizSettings={quizSettings}
          onAddQuestion={addQuestion}
          onBackToQuiz={closeAdminPanel}
          onDeleteQuestion={deleteQuestion}
          onDeleteUser={deleteUser}
          onLogout={logoutAdmin}
          onToggleTheme={toggleTheme}
          onToggleUserBlock={toggleUserBlock}
          onUpdateContestSettings={updateContestSettings}
          onUpdateQuizSettings={updateQuizSettings}
          onUpdateQuestion={updateQuestion}
          onUpdateUser={updateUser}
          questions={questions}
          theme={theme}
          users={users}
        />
      );
    }

    if (mode === "landing") {
      return (
        <LandingPage
          onLogin={() => goToPage("login")}
          onSignup={() => goToPage("register")}
        />
      );
    }

    if (currentUser) {
      const currentUserRecord = getCurrentUserRecord();
      const isCurrentUserBlocked = Boolean(currentUserRecord?.blocked);
      const activeUser = currentUserRecord || currentUser;
      if (mode === "compiler") {
        return (
          <CodeCompiler
            workspace="compiler/editor"
            onLogout={logout}
            onToggleTheme={toggleTheme}
            theme={theme}
            user={activeUser}
          />
        );
      }

      const accountSections = [
        "profile",
        "editProfile",
        "certificate",
        "resume",
        "logout",
      ];

      if (accountSections.includes(mode)) {
        return isCurrentUserBlocked ? (
          <Quiz
            onLogout={logout}
            onPracticeComplete={recordQuizComplete}
            onToggleTheme={toggleTheme}
            questions={questions}
            routeCategory={routeCategory}
            theme={theme}
            user={activeUser}
            users={users}
            userBlocked={isCurrentUserBlocked}
            contestSettings={contestSettings}
            contestLanding={mode === "contest"}
            onChangePractice={() => goToPage("quiz")}
            onOpenContest={() => goToPage("contest")}
            onSelectCategory={goToQuizCategory}
          />
        ) : (
          <UserDetail
            contestSettings={contestSettings}
            onBackToQuiz={() => {
              if (window.history.length > 1) {
                navigate(-1);
                return;
              }

              goToPage("quiz", { replace: true });
            }}
            onLogout={logout}
            onSaveProfile={updateUser}
            onToggleTheme={toggleTheme}
            section={mode}
            theme={theme}
            user={activeUser}
            users={users}
          />
        );
      }

      if (mode === "Questiondetail") {
        return (
          <Questiondetail key={location.pathname}
            theme={theme}
            user={activeUser}
            problemId={location.pathname.replace(/^\/problem\//, "")}
          />
        );
      }

      return (
        <Quiz
          onLogout={logout}
          onPracticeComplete={recordQuizComplete}
          onToggleTheme={toggleTheme}
          questions={questions}
          routeCategory={routeCategory}
          theme={theme}
          user={activeUser}
          users={users}
          userBlocked={isCurrentUserBlocked}
          contestSettings={contestSettings}
          contestLanding={mode === "contest"}
          quizLanding={mode === "quizStart"}
          quizSettings={quizSettings}
          onChangePractice={() => goToPage("quiz")}
          onOpenContest={() => goToPage("contest")}
          onSelectCategory={goToQuizCategory}
        />
      );
    }

    if (mode === "reset") {
      return (
        <ResetPassword
          form={form}
          isLoading={authLoading}
          message={message}
          onBack={() => {
            if (window.history.length > 1) {
              navigate(-1);
            } else {
              goToPage("login", { replace: true, state: premiumReturn });
            }
            setResetStep("email");
            setResetRequest(null);
            setForm({
              name: "",
              email: "",
              otp: "",
              password: "",
              dailyChallengeEmailOptIn: false,
            });
            setMessage("");
          }}
          onChange={updateForm}
          onSendOtp={handleSendResetOtp}
          onSubmit={handleResetPassword}
          resetStep={resetStep}
          resendAt={resetRequest?.resendAt || 0}
        />
      );
    }

    const isRegister = mode === "register";

    return (
      <AuthPage
        form={form}
        premiumReturn={premiumReturn}
        isLoading={authLoading}
        isRegister={isRegister}
        message={message}
        onChange={updateForm}
        onForgotPassword={openResetPassword}
        onSubmit={handleSubmit}
        onSwitchMode={switchMode}
      />
    );
  };

  if (!sessionReady && mode !== "landing") {
    return (
      <main className={`quiz-shell ${theme}-theme`}>
        <LoadingState label="Checking your session..." error={sessionError}
          onRetry={() => setSessionRetry(value => value + 1)} />
      </main>
    );
  }

  const currentPage = (
    <Suspense
      fallback={
        <main className={`quiz-shell ${theme}-theme`}>
          <LoadingState label="Loading page..." />
        </main>
      }
    >
      {renderPage()}
    </Suspense>
  );

  return (
    <>
    <SEOManager />
    {signOutError && <p role="alert" className="form-message">{signOutError}</p>}
    <Routes>
      <Route path="/" element={currentPage} />
      <Route path="/index.html" element={currentPage} />
      <Route path="/joinnow" element={<Join />} />

      <Route path="/aboutus/codesnipers" element={<AboutUs />} />
      <Route path="/privacy/codesnipers" element={<PrivacyPolicy />} />
      <Route path="/contactus/codesnipers" element={<ContactUs />} />
      <Route path="/participate/challenge/react/" element={<Participates />} />
      <Route path="/submit" element={<Thanks />} />
      <Route
        path="/participate/challenge/frontend/"
        element={<Participates />}
      />
      <Route
        path="/participate/challenge/javascript/"
        element={<Participates />}
      />
      <Route path="/participate/challenge/react/" element={<Participates />} />
      <Route path="/submit" element={<Thanks />} />
      <Route
        path="/participate/challenge/frontend/"
        element={<Participates />}
      />
      <Route
        path="/participate/challenge/javascript/"
        element={<Participates />}
      />
      <Route path="/quiz/start" element={currentPage} />
      <Route path="/quiz/start/" element={currentPage} />
      <Route path="/javaproblem" element={<Problems />} />
      <Route path="/quiz/cppproblem" element={<Problems />} />
      <Route path="/htmlproblem" element={<Problems />} />
      <Route path="/cssproblem" element={<Problems />} />
      <Route path="/javascriptproblem" element={<Problems />} />
      <Route path="/question-details" element={currentPage} />
      <Route path="/problem/:id" element={currentPage} />

      <Route
        path="/practice/:languageSlug"
        element={<PracticeLearningPath account={currentUser?.id} />}
      />
      <Route
        path="/practice/:languageSlug/modules/:moduleId"
        element={<PracticeLearningPath account={currentUser?.id} />}
      />
      <Route
        path="/practice-question/:id"
        element={
          <Questiondetail key={location.pathname}
            questionSource="practice"
            theme={theme}
            user={currentUser}
          />
        }
      />

      <Route path="/practice" element={<Practice></Practice>} />
      <Route path="/game" element={<Game></Game>} />
      <Route path="/all-problem" element={<Problems />} />
      <Route path="/startquiz" element={<StartQuiz1 />} />
      <Route path="/practice-sheet" element={<Practice />} />
      <Route path="/dsa-problem-sheet" element={<Problemsheet />} />

      {[pageRoutes.premiumLibrary, pageRoutes.premiumInterview, pageRoutes.premiumRoadmaps].map(path =>
        <Route key={path} path={path} element={currentUser
          ? <PremiumLibrary key={path + currentUser.id} path={path}
              account={currentUser.id} theme={theme} onToggleTheme={toggleTheme} />
          : <Navigate to={pageRoutes.login} replace />} />)}
      {[pageRoutes.premium, pageRoutes.premiumDashboard].map(path => (
        <Route key={path} path={path} element={
          path === pageRoutes.premiumDashboard && !currentUser
            ? <Navigate to={pageRoutes.login} replace />
            : <PremiumPricing
                key={path + (currentUser?.id || "guest")}
                dashboard={path === pageRoutes.premiumDashboard}
                onLogin={beginReauthentication}
                onToggleTheme={toggleTheme}
                theme={theme}
                user={currentUser}
              />
        } />
      ))}
      <Route
        path="/admin/premium"
        element={<Navigate to={pageRoutes.admin} replace />}
      />
      <Route path={pageRoutes.login} element={currentPage} />
      <Route path={pageRoutes.register} element={currentPage} />
      <Route path={pageRoutes.reset} element={currentPage} />
      <Route path={pageRoutes.quiz} element={currentPage} />
      <Route path={pageRoutes.quizJava} element={currentPage} />
      <Route path={pageRoutes.contest} element={currentPage} />
      <Route path={pageRoutes.compiler} element={currentPage} />
      <Route path="/quiz/:categorySlug" element={currentPage} />
      <Route path={pageRoutes.profile} element={currentPage} />
      <Route path={pageRoutes.publicSettings} element={currentUser
        ? <DeveloperEditor account={currentUser.id} key={currentUser.id} />
        : <Navigate to={pageRoutes.login} replace />} />
      <Route path={pageRoutes.editProfile} element={currentPage} />
      <Route path="/assessment/:attemptId" element={<AssessmentPage key={currentUser?.id} account={currentUser?.id} />} />
      <Route path="/certificate/:certificateId" element={<CertificatePage />} />
      <Route path={pageRoutes.certificate} element={currentPage} />
      <Route path={pageRoutes.resume} element={currentPage} />
      <Route path={pageRoutes.logout} element={currentPage} />
      <Route path={pageRoutes.admin} element={currentPage} />

      <Route
        path="*"
        element={
          <Navigate
            to={currentUser ? pageRoutes.quiz : pageRoutes.landing}
            replace
          />
        }
      />
    </Routes>
    </>
  );
}

export default App;
