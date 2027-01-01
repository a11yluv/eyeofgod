(() => {
  'use strict';

  const API_URL = 'https://eog-api.eyeofgods.workers.dev/api/v1/storage/smoke-test';
  const statusNode = document.getElementById('test-status');
  const resultNode = document.getElementById('test-result');

  const params = new URLSearchParams(window.location.hash.slice(1));
  const token = params.get('key') || '';
  window.history.replaceState(null, '', window.location.pathname + window.location.search);

  if (!token) {
    statusNode.textContent = 'Missing temporary test authorization.';
    resultNode.textContent = 'Open the temporary test link supplied for this run.';
    document.documentElement.dataset.testResult = 'failed';
    return;
  }

  statusNode.textContent = 'Running the storage test…';
  resultNode.textContent = 'The page is asking the EOG API to create, read and remove the fixed test object.';

  fetch(API_URL, {
    method: 'POST',
    body: '',
    mode: 'cors',
    credentials: 'omit',
    cache: 'no-store',
    redirect: 'error',
    headers: {
      'Authorization': 'Bearer ' + token
    }
  }).then(async response => {
    let result;
    try {
      result = await response.json();
    } catch (_) {
      throw new Error('The API returned a non-JSON response.');
    }

    resultNode.textContent = JSON.stringify(result, null, 2);
    const passed = response.ok &&
      result.ok === true &&
      result.object === 'hi' &&
      result.contentVerified === true &&
      result.created === true &&
      result.deleted === true &&
      result.confirmedAbsent === true;

    if (!passed) {
      statusNode.textContent = 'The storage test failed. See the response below.';
      document.documentElement.dataset.testResult = 'failed';
      return;
    }

    statusNode.textContent = 'Success: the file was created, read back, and deleted.';
    document.documentElement.dataset.testResult = 'passed';
  }).catch(error => {
    statusNode.textContent = 'The storage test could not complete.';
    resultNode.textContent = error instanceof Error ? error.message : 'The API request failed.';
    document.documentElement.dataset.testResult = 'failed';
  });
})();