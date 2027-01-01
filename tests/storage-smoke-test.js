(() => {
  'use strict';

  const API_URL = 'https://eog-api.eyeofgods.workers.dev/api/v1/storage/smoke-test';
  const statusNode = document.getElementById('test-status');
  const resultNode = document.getElementById('test-result');

  function showFailure(message) {
    statusNode.textContent = 'The storage test did not complete.';
    resultNode.textContent = message;
    document.documentElement.dataset.testResult = 'failed';
  }

  fetch(API_URL, {
    method: 'POST',
    mode: 'cors',
    credentials: 'omit',
    cache: 'no-store',
    redirect: 'error'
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
    showFailure(error instanceof Error ? error.message : 'The API request failed.');
  });
})();