import React from 'react';
import { render, screen } from '@testing-library/react';
import Comments from '../by-repo/comments';
import { Comment, PullRequest, Summary } from '../types';

type Payload = Summary['comments'][string]['data'][number];

const repo = (name: string, data: Payload[]) => ({
  [name]: { repo: { name, url: `https://api.github.com/repos/${name}` }, data },
});

const makeComment = (overrides?: Partial<Comment>): Comment => ({
  body: 'comment',
  created_at: '2024-01-15T10:00:00Z',
  updated_at: '2024-01-15T10:00:00Z',
  html_url: 'https://github.com/user/repo/comment/1',
  ...overrides,
});

const makePullRequest = (state: string): PullRequest => ({
  title: 'Test PR',
  url: 'https://api.github.com/repos/user/repo/pulls/2',
  html_url: 'https://github.com/user/repo/pull/2',
  number: 2,
  state,
  updated_at: '2024-01-15T10:00:00Z',
  additions: 1,
  deletions: 1,
  merged: false,
});

const issueComment = (state: 'open' | 'closed'): Payload => ({
  action: 'created',
  comment: makeComment(),
  issue: {
    title: 'Test Issue',
    number: 1,
    url: 'https://api.github.com/repos/user/repo/issues/1',
    html_url: 'https://github.com/user/repo/issues/1',
    state,
  },
});

const reviewComment = (state: string): Payload => ({
  action: 'created',
  comment: makeComment(),
  pull_request: makePullRequest(state),
});

const review: Payload = {
  action: 'created',
  pull_request: makePullRequest('open'),
  review: {
    body: 'review',
    commit_id: 'abcdef123456',
    html_url: 'https://github.com/user/repo/pull/2#review',
    pull_request_url: 'https://api.github.com/repos/user/repo/pulls/2',
    state: 'commented',
    submitted_at: '2024-02-20T10:00:00Z',
  },
};

const commitComment: Payload = { comment: makeComment({ commit_id: 'abcdef123456' }), public: true };

describe('Comments', () => {
  test('コメントの合計件数とリポジトリ数、リポジトリごとの件数が表示される', () => {
    render(
      <Comments
        comments={{
          ...repo('user/a', [issueComment('open'), commitComment]),
          ...repo('user/b', [reviewComment('open')]),
        }}
      />,
    );

    expect(screen.getByText(/3 Comments in 2 repositories/)).toBeInTheDocument();
    expect(screen.getByText(/^\s*2 Comments$/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'user/a', hidden: true })).toHaveAttribute(
      'href',
      'https://github.com/user/a',
    );
  });

  test.each<[string, Payload, { icon: string; label: string; title: string }]>([
    ['openのIssue', issueComment('open'), { icon: 'issue-opened', label: '#1', title: 'Test Issue' }],
    ['closedのIssue', issueComment('closed'), { icon: 'issue-closed', label: '#1', title: 'Test Issue' }],
    ['openのPR', reviewComment('open'), { icon: 'git-pull-request', label: '#2', title: 'Test PR' }],
    ['closedのPR', reviewComment('closed'), { icon: 'git-merge', label: '#2', title: 'Test PR' }],
    ['コミット', commitComment, { icon: 'git-commit', label: 'abcdef', title: 'Commented' }],
  ])('%sへのコメントは対応するアイコン・番号・タイトルで表示される', (_name, payload, expected) => {
    render(<Comments comments={repo('user/repo', [payload])} />);

    const link = screen.getByRole('link', { name: expected.label, hidden: true });
    expect(link).toHaveAttribute('href', 'https://github.com/user/repo/comment/1');
    expect(link.querySelector(`.octicon-${expected.icon}`)).toBeInTheDocument();
    expect(link.closest('li')).toHaveTextContent(expected.title);
  });

  test('PRレビューはレビューのURLと提出日時で表示される', () => {
    render(<Comments comments={repo('user/repo', [review])} />);

    const link = screen.getByRole('link', { name: '#2', hidden: true });
    expect(link).toHaveAttribute('href', 'https://github.com/user/repo/pull/2#review');
    expect(link.closest('li')).toHaveTextContent('2024-02-20');
  });
});
