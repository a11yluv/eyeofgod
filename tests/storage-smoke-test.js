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
  resultNode.textContent = 'The page is asking the EOG API to create, read and keep the fixed test object in the bucket.';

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
      (result.created === true || result.alreadyExisted === true) &&
      result.retained === true &&
      result.confirmedPresent === true;

    if (!passed) {
      statusNode.textContent = 'The storage test failed. See the response below.';
      document.documentElement.dataset.testResult = 'failed';
      return;
    }

    statusNode.textContent = result.created
      ? 'Success: hi was created, read back, and left in your bucket.'
      : 'Success: hi already existed with the correct contents and was left in your bucket.';
    document.documentElement.dataset.testResult = 'passed';
  }).catch(error => {
    statusNode.textContent = 'The storage test could not complete.';
    resultNode.textContent = error instanceof Error ? error.message : 'The API request failed.';
    document.documentElement.dataset.testResult = 'failed';
  });
})();