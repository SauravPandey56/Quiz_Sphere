// GET /api/quizzes is paginated (10 per page by default). Dashboards need the
// whole list, so walk every page. The client is passed in (instead of
// importing apiClient) so this stays testable outside the browser.
export const QUIZ_PAGE_SIZE = 50;
const MAX_PAGES = 200;

export const fetchAllQuizzes = async (client, { pageSize = QUIZ_PAGE_SIZE } = {}) => {
  const all = [];
  let page = 1;
  let pages = 1;
  do {
    const { data } = await client.get('/api/quizzes', { params: { page, limit: pageSize } });
    all.push(...(Array.isArray(data?.quizzes) ? data.quizzes : []));
    pages = Number(data?.pages) || 1;
    page += 1;
  } while (page <= pages && page <= MAX_PAGES);
  return all;
};
