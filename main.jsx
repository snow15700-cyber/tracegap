import { createRoot } from 'react-dom/client';
import { view } from '@forge/bridge';
import IssuePanel from './IssuePanel.jsx';
import GlobalPage from './GlobalPage.jsx';
import ContextSummary from './ContextSummary.jsx';
import './styles.css';

// 같은 화면 코드를 두 곳(이슈 패널, 전역 페이지)에서 써요. 어디서 열렸는지 보고 고릅니다.
view.theme?.enable?.();
view.getContext().then((ctx) => {
  const screens = { 'tracegap-issue-panel': IssuePanel, 'tracegap-issue-context': ContextSummary };
  const Screen = screens[ctx.moduleKey] ?? GlobalPage;
  createRoot(document.getElementById('root')).render(<Screen />);
});
