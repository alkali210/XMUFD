(function() {
  'use strict';

  console.log('[XMU Downloader Inline] Content script loaded!');
  console.log('[XMU Downloader Inline] Current URL:', window.location.href);

  let filesData = [];
  let panel = null;
  let courseData = null; // 存储课程结构数据
  let scanningCourse = false; // 是否正在扫描课程
  let selectedFiles = new Set(); // 存储选中的文件ID

  // 创建下载面板UI
  function createDownloadPanel() {
    if (panel) {
      return panel;
    }

    const panelHTML = `
      <div id="xmu-downloader-panel">
        <div id="xmu-downloader-header">
          <div id="xmu-downloader-title">
            <span>XMUFD</span>
          </div>
          <div id="xmu-downloader-controls">
            <button id="xmu-minimize-btn" title="最小化">−</button>
            <button id="xmu-close-btn" title="关闭">×</button>
          </div>
        </div>
        <div id="xmu-downloader-content">
          <div id="xmu-downloader-toolbar">
            <button id="xmu-scan-course-btn" class="xmu-toolbar-btn">扫描课程</button>
            <button id="xmu-current-page-btn" class="xmu-toolbar-btn active">当前页面</button>
          </div>
          <div id="xmu-downloader-status">正在检测文件...</div>
          <div id="xmu-files-container"></div>
        </div>
      </div>
    `;

    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = panelHTML;
    panel = tempDiv.firstElementChild;

    document.body.appendChild(panel);

    // 添加拖拽功能
    makeDraggable(panel);

    // 添加控制按钮事件
    const minimizeBtn = panel.querySelector('#xmu-minimize-btn');
    const closeBtn = panel.querySelector('#xmu-close-btn');

    minimizeBtn.addEventListener('click', () => {
      panel.classList.toggle('minimized');
      minimizeBtn.textContent = panel.classList.contains('minimized') ? '+' : '−';
    });

    closeBtn.addEventListener('click', () => {
      panel.style.display = 'none';
    });

    // 添加工具栏按钮事件
    const scanCourseBtn = panel.querySelector('#xmu-scan-course-btn');
    const currentPageBtn = panel.querySelector('#xmu-current-page-btn');

    scanCourseBtn.addEventListener('click', () => {
      if (scanningCourse) {
        console.log('[XMU Downloader Inline] Scan already in progress, ignoring click');
        return;
      }
      scanCourseBtn.classList.add('active');
      currentPageBtn.classList.remove('active');
      scanEntireCourse();
    });

    currentPageBtn.addEventListener('click', () => {
      currentPageBtn.classList.add('active');
      scanCourseBtn.classList.remove('active');
      checkAndFetchFiles();
    });

    console.log('[XMU Downloader Inline] Panel created');
    return panel;
  }

  // 使面板可拖拽
  function makeDraggable(element) {
    const header = element.querySelector('#xmu-downloader-header');
    let pos1 = 0, pos2 = 0, pos3 = 0, pos4 = 0;

    header.onmousedown = dragMouseDown;

    function dragMouseDown(e) {
      e.preventDefault();
      pos3 = e.clientX;
      pos4 = e.clientY;
      document.onmouseup = closeDragElement;
      document.onmousemove = elementDrag;
    }

    function elementDrag(e) {
      e.preventDefault();
      pos1 = pos3 - e.clientX;
      pos2 = pos4 - e.clientY;
      pos3 = e.clientX;
      pos4 = e.clientY;
      element.style.top = (element.offsetTop - pos2) + "px";
      element.style.left = (element.offsetLeft - pos1) + "px";
      element.style.right = "auto";
    }

    function closeDragElement() {
      document.onmouseup = null;
      document.onmousemove = null;
    }
  }

  // 更新文件列表显示
  function updateFilesList(files) {
    filesData = files;

    if (!panel) {
      createDownloadPanel();
    }

    panel.style.display = 'block';

    const statusDiv = panel.querySelector('#xmu-downloader-status');
    const container = panel.querySelector('#xmu-files-container');

    if (!files || files.length === 0) {
      statusDiv.textContent = '当前页面没有检测到文件';
      statusDiv.className = '';
      container.innerHTML = `
        <div class="xmu-empty-state">
          <div class="xmu-empty-text">
            请导航到包含文件的活动页面<br>
            文件检测到后会自动显示
          </div>
        </div>
      `;
      return;
    }

    statusDiv.textContent = `检测到 ${files.length} 个文件`;
    statusDiv.className = 'success';

    let html = '';
    
    // 如果是课程扫描模式，显示带复选框的树形结构
    if (courseData) {
      html += renderCourseTree(courseData);
    } else {
      // 当前页面模式，显示简单列表
      files.forEach((file, index) => {
        html += `
          <div class="xmu-file-item" data-index="${index}">
            <div class="xmu-file-info">
              <div class="xmu-file-name" title="${escapeHtml(file.name)}">
                ${escapeHtml(file.name)}
              </div>
              <div class="xmu-file-id">ID: ${file.id}</div>
            </div>
            <button class="xmu-download-btn" data-file-id="${file.id}" data-file-name="${escapeHtml(file.name)}">
              下载
            </button>
          </div>
        `;
      });

      if (files.length > 1) {
        html += `
          <button class="xmu-download-all-btn" id="xmu-download-all">
            下载全部 (${files.length} 个文件)
          </button>
        `;
      }
    }

    container.innerHTML = html;

    // 添加下载按钮事件
    container.querySelectorAll('.xmu-download-btn').forEach(btn => {
      btn.addEventListener('click', function() {
        const fileId = this.getAttribute('data-file-id');
        const fileName = this.getAttribute('data-file-name');
        downloadFile(fileId, fileName, this);
      });
    });

    // 添加下载全部按钮事件
    const downloadAllBtn = container.querySelector('#xmu-download-all');
    if (downloadAllBtn) {
      downloadAllBtn.addEventListener('click', function() {
        downloadAllFiles(this);
      });
    }

    // 添加复选框事件（课程模式）
    if (courseData) {
      setupCheckboxEvents(container);
    }

    // 添加下载选中按钮事件
    const downloadSelectedBtn = container.querySelector('#xmu-download-selected');
    if (downloadSelectedBtn) {
      downloadSelectedBtn.addEventListener('click', function() {
        downloadSelectedFiles(this);
      });
    }

    console.log('[XMU Downloader Inline] Files list updated:', files.length);
  }

  // 下载单个文件
  function downloadFile(fileId, fileName, button) {
    console.log('[XMU Downloader Inline] Downloading:', fileName);

    button.disabled = true;
    button.textContent = '下载中...';

    chrome.runtime.sendMessage({
      type: 'DOWNLOAD_FILE',
      fileId: fileId,
      fileName: fileName
    }, response => {
      if (chrome.runtime.lastError) {
        console.error('[XMU Downloader Inline] Download error:', chrome.runtime.lastError);
        button.textContent = '失败';
        setTimeout(() => {
          button.textContent = '重试';
          button.disabled = false;
        }, 2000);
      } else if (response && response.success) {
        console.log('[XMU Downloader Inline] Download success');
        button.textContent = '完成';
        setTimeout(() => {
          button.textContent = '下载';
          button.disabled = false;
        }, 2000);
      } else {
        console.error('[XMU Downloader Inline] Download failed:', response);
        button.textContent = '失败';
        setTimeout(() => {
          button.textContent = '重试';
          button.disabled = false;
        }, 2000);
      }
    });
  }

  // 下载全部文件
  function downloadAllFiles(button) {
    console.log('[XMU Downloader Inline] Downloading all files:', filesData.length);

    button.disabled = true;
    const originalText = button.textContent;

    let completed = 0;
    const total = filesData.length;

    filesData.forEach((file, index) => {
      setTimeout(() => {
        chrome.runtime.sendMessage({
          type: 'DOWNLOAD_FILE',
          fileId: file.id,
          fileName: file.name
        }, response => {
          completed++;
          button.textContent = `下载中... (${completed}/${total})`;

          if (completed === total) {
            button.textContent = '全部完成';
            setTimeout(() => {
              button.textContent = originalText;
              button.disabled = false;
            }, 3000);
          }
        });
      }, index * 500); // 每个文件间隔500ms
    });
  }

  // HTML转义
  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // 拦截 fetch 请求
  const originalFetch = window.fetch;
  window.fetch = async function(...args) {
    const url = args[0];

    if (typeof url === 'string' && url.includes('/api/')) {
      console.log('[XMU Downloader Inline] Fetch API request:', url);
    }

    const response = await originalFetch.apply(this, args);

    if (typeof url === 'string') {
      const isUploadRef = url.includes('upload_reference') || url.includes('upload-reference');
      const isActivities = url.includes('/api/activities/');
      const hasReference = url.includes('reference');

      if ((isActivities && isUploadRef) || (isActivities && hasReference)) {
        console.log('[XMU Downloader Inline] ✓ MATCHED upload_references API!');
        console.log('[XMU Downloader Inline] Matched URL:', url);
        const clonedResponse = response.clone();

        clonedResponse.json().then(data => {
          console.log('[XMU Downloader Inline] API Response data:', data);
          processFilesData(data);
        }).catch(err => {
          console.error('[XMU Downloader Inline] 解析响应失败:', err);
        });
      }
    }

    return response;
  };

  console.log('[XMU Downloader Inline] Fetch interceptor installed');

  // 拦截 XMLHttpRequest
  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function(method, url, ...rest) {
    this._url = url;

    if (typeof url === 'string' && url.includes('/api/')) {
      console.log('[XMU Downloader Inline] XHR API request:', url);
    }

    return originalOpen.apply(this, [method, url, ...rest]);
  };

  XMLHttpRequest.prototype.send = function(...args) {
    const self = this;

    this.addEventListener('load', function() {
      if (self._url && typeof self._url === 'string') {
        const isUploadRef = self._url.includes('upload_reference') || self._url.includes('upload-reference');
        const isActivities = self._url.includes('/api/activities/');
        const hasReference = self._url.includes('reference');

        if ((isActivities && isUploadRef) || (isActivities && hasReference)) {
          console.log('[XMU Downloader Inline] ✓ MATCHED upload_references API via XHR!');
          console.log('[XMU Downloader Inline] Matched URL:', self._url);
          try {
            const data = JSON.parse(this.responseText);
            console.log('[XMU Downloader Inline] XHR Response data:', data);
            processFilesData(data);
          } catch (err) {
            console.error('[XMU Downloader Inline] 解析响应失败:', err);
          }
        }
      }
    });

    return originalSend.apply(this, args);
  };

  console.log('[XMU Downloader Inline] XHR interceptor installed');

  // 处理文件数据
  function processFilesData(data) {
    console.log('[XMU Downloader Inline] Processing files data...');
    console.log('[XMU Downloader Inline] Data keys:', Object.keys(data));

    const references = data.referances || data.references || data.value || [];
    console.log('[XMU Downloader Inline] Found references:', references);

    if (references && references.length > 0) {
      const files = references.map(ref => {
        console.log('[XMU Downloader Inline] Processing reference:', ref);
        return {
          id: ref.id || ref.reference_id,
          name: ref.name || ref.reference_name || ref.title || '未命名文件'
        };
      });

      console.log('[XMU Downloader Inline] Extracted files:', files);
      updateFilesList(files);
    } else {
      console.log('[XMU Downloader Inline] No files found in response');
      updateFilesList([]);
    }
  }

  // 页面加载完成后检查文件
  window.addEventListener('load', function() {
    console.log('[XMU Downloader Inline] Window load event fired');
    checkAndFetchFiles();
  });

  // hash变化时检查文件
  window.addEventListener('hashchange', function() {
    console.log('[XMU Downloader Inline] Hash changed, checking for activity ID...');
    checkAndFetchFiles();
  });

  // 检查并获取文件
  function checkAndFetchFiles() {
    const url = window.location.href;
    console.log('[XMU Downloader Inline] Analyzing URL:', url);

    let activityId = null;

    // 尝试从hash中提取activity ID
    const hashMatch = window.location.hash.match(/#\/(\d+)/);
    if (hashMatch) {
      activityId = hashMatch[1];
      console.log('[XMU Downloader Inline] ✓ Found activity ID in hash:', activityId);
    }

    // 尝试从路径中提取activity ID
    if (!activityId) {
      const pathMatch = url.match(/\/activities\/(\d+)/);
      if (pathMatch) {
        activityId = pathMatch[1];
        console.log('[XMU Downloader Inline] ✓ Found activity ID in path:', activityId);
      }
    }

    // 尝试从learning-activity中提取
    if (!activityId) {
      const learningMatch = url.match(/learning-activity\/[^#]*#\/(\d+)/);
      if (learningMatch) {
        activityId = learningMatch[1];
        console.log('[XMU Downloader Inline] ✓ Found activity ID in learning-activity:', activityId);
      }
    }

    if (activityId) {
      console.log('[XMU Downloader Inline] Activity ID confirmed:', activityId);
      fetchFilesForActivity(activityId);
    } else {
      console.log('[XMU Downloader Inline] ❌ No activity ID found in URL');
    }
  }

  // 获取活动的文件
  function fetchFilesForActivity(activityId) {
    const apiUrl = `https://lnt.xmu.edu.cn/api/activities/${activityId}/upload_references`;
    console.log('[XMU Downloader Inline] Attempting to fetch:', apiUrl);

    fetch(apiUrl, {
      credentials: 'include'
    })
      .then(response => {
        console.log('[XMU Downloader Inline] Fetch response status:', response.status);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        return response.json();
      })
      .then(data => {
        console.log('[XMU Downloader Inline] ✓ Successfully fetched data:', data);
        processFilesData(data);
      })
      .catch(error => {
        console.error('[XMU Downloader Inline] Fetch error:', error);
      });
  }

  console.log('[XMU Downloader Inline] All interceptors ready!');
  console.log('[XMU Downloader Inline] Waiting for API requests...');

  // 导出测试函数
  window.XMUDownloaderTest = function() {
    console.log('[XMU Downloader Inline] Manual test function called');
    checkAndFetchFiles();
  };

  console.log('[XMU Downloader Inline] Type XMUDownloaderTest() to manually trigger file detection');

  // ========== 新功能：扫描整个课程 ==========

  // 扫描整个课程
  async function scanEntireCourse() {
    console.log('[XMU Downloader Inline] Starting course scan...');
    
    if (scanningCourse) {
      console.log('[XMU Downloader Inline] Scan already in progress, aborting');
      return;
    }
    
    if (!panel) {
      createDownloadPanel();
    }
    
    panel.style.display = 'block';
    const statusDiv = panel.querySelector('#xmu-downloader-status');
    const container = panel.querySelector('#xmu-files-container');
    const scanCourseBtn = panel.querySelector('#xmu-scan-course-btn');
    
    // 禁用扫描按钮
    if (scanCourseBtn) {
      scanCourseBtn.disabled = true;
      scanCourseBtn.textContent = '扫描中...';
    }
    
    statusDiv.textContent = '正在扫描课程结构...';
    statusDiv.className = 'loading';
    
    scanningCourse = true;
    selectedFiles.clear();
    
    try {
      // 从URL中提取课程ID
      const courseId = extractCourseId();
      if (!courseId) {
        throw new Error('无法识别课程ID。\n\n请确保：\n1. 您在课程页面内（URL包含 /courses/数字）\n2. 或在某个课程活动页面内\n\n当前URL: ' + window.location.href);
      }
      
      await scanCourseWithId(courseId);
      
    } catch (error) {
      console.error('[XMU Downloader Inline] Course scan error:', error);
      statusDiv.textContent = `扫描失败`;
      statusDiv.className = 'error';
      
      // 重新启用扫描按钮
      const scanCourseBtn = panel.querySelector('#xmu-scan-course-btn');
      if (scanCourseBtn) {
        scanCourseBtn.disabled = false;
        scanCourseBtn.textContent = '扫描课程';
      }
      
      container.innerHTML = `
        <div class="xmu-error-state">
          <div class="xmu-error-text">${escapeHtml(error.message)}</div>
          <button class="xmu-retry-btn" id="xmu-retry-scan">重试</button>
        </div>
      `;
      
      // 重新绑定重试按钮
      const retryBtn = container.querySelector('#xmu-retry-scan');
      if (retryBtn) {
        retryBtn.addEventListener('click', () => scanEntireCourse());
      }
    } finally {
      scanningCourse = false;
      
      // 确保按钮被重新启用
      const scanCourseBtn = panel.querySelector('#xmu-scan-course-btn');
      if (scanCourseBtn) {
        scanCourseBtn.disabled = false;
        scanCourseBtn.textContent = '扫描课程';
      }
    }
  }
  
  // 使用指定的课程ID进行扫描
  async function scanCourseWithId(courseId) {
    console.log('[XMU Downloader Inline] Scanning course with ID:', courseId);
    
    if (!panel) {
      createDownloadPanel();
    }
    
    const statusDiv = panel.querySelector('#xmu-downloader-status');
    const container = panel.querySelector('#xmu-files-container');
    const scanCourseBtn = panel.querySelector('#xmu-scan-course-btn');
    
    // 禁用扫描按钮
    if (scanCourseBtn) {
      scanCourseBtn.disabled = true;
      scanCourseBtn.textContent = '扫描中...';
    }
    
    statusDiv.textContent = `正在获取课程信息...`;
    statusDiv.className = 'loading';
    
    scanningCourse = true;
    selectedFiles.clear();
    
    try {
      console.log('[XMU Downloader Inline] Course ID:', courseId);
      statusDiv.textContent = `正在获取课程信息...`;
      
      // 获取课程结构
      const courseStructure = await fetchCourseStructure(courseId);
      console.log('[XMU Downloader Inline] Course structure:', courseStructure);
      
      statusDiv.textContent = '正在扫描所有模块和课时...';
      
      // 扫描所有活动的文件
      const allFiles = await scanAllActivities(courseStructure);
      console.log('[XMU Downloader Inline] Total files found:', allFiles.length);
      
      // 构建课程数据
      courseData = {
        courseId: courseStructure.courseId,
        modules: courseStructure.modules,
        files: allFiles
      };
      
      filesData = allFiles;
      updateFilesList(allFiles);
      
      statusDiv.textContent = `扫描完成！找到 ${allFiles.length} 个文件`;
      statusDiv.className = 'success';
      
    } catch (error) {
      console.error('[XMU Downloader Inline] Course scan with ID error:', error);
      statusDiv.textContent = `扫描失败`;
      statusDiv.className = 'error';
      
      // 重新启用扫描按钮
      const scanCourseBtn = panel.querySelector('#xmu-scan-course-btn');
      if (scanCourseBtn) {
        scanCourseBtn.disabled = false;
        scanCourseBtn.textContent = '扫描课程';
      }
      
      container.innerHTML = `
        <div class="xmu-error-state">
          <div class="xmu-error-text">扫描课程 ${escapeHtml(String(courseId))} 失败：<br>${escapeHtml(error.message)}</div>
          <div class="xmu-manual-input" style="margin: 15px 0;">
            <input type="text" id="xmu-manual-course-id-2" placeholder="请输入正确的课程ID" value="${escapeHtml(String(courseId))}"
              style="width: 100%; padding: 8px; border: 1px solid #cbd5e0; border-radius: 4px; font-size: 13px;">
            <button class="xmu-retry-btn" id="xmu-manual-scan-2" style="margin-top: 8px; width: 100%;">使用此课程ID重新扫描</button>
          </div>
          <button class="xmu-retry-btn" id="xmu-retry-scan2">重试</button>
        </div>
      `;
      
      const retryBtn = container.querySelector('#xmu-retry-scan2');
      if (retryBtn) {
        retryBtn.addEventListener('click', () => scanCourseWithId(courseId));
      }
      
      // 绑定手动扫描按钮
      const manualBtn = container.querySelector('#xmu-manual-scan-2');
      const manualInput = container.querySelector('#xmu-manual-course-id-2');
      if (manualBtn && manualInput) {
        manualBtn.addEventListener('click', () => {
          const manualCourseId = manualInput.value.trim();
          if (manualCourseId && /^\d+$/.test(manualCourseId)) {
            scanCourseWithId(manualCourseId);
          } else {
            alert('请输入有效的课程ID（纯数字）');
          }
        });
        
        // 支持回车键
        manualInput.addEventListener('keypress', (e) => {
          if (e.key === 'Enter') {
            manualBtn.click();
          }
        });
      }
    } finally {
      scanningCourse = false;
      
      // 确保按钮被重新启用
      const scanCourseBtn = panel.querySelector('#xmu-scan-course-btn');
      if (scanCourseBtn) {
        scanCourseBtn.disabled = false;
        scanCourseBtn.textContent = '扫描课程';
      }
    }
  }
  
  // 从URL中提取课程ID
  function extractCourseId() {
    const url = window.location.href;
    console.log('[XMU Downloader Inline] Extracting course ID from URL:', url);
    
    // 方法1: 从路径中提取 /courses/123 或 /course/123
    let match = url.match(/\/course[s]?\/(\d+)/);
    if (match) {
      console.log('[XMU Downloader Inline] Found course ID in path:', match[1]);
      return match[1];
    }
    
    // 方法2: 从learning-activity路径中提取
    match = url.match(/\/learning-activity\/(\d+)/);
    if (match) {
      console.log('[XMU Downloader Inline] Found course ID in learning-activity:', match[1]);
      return match[1];
    }
    
    // 方法3: 从hash中提取 #/courses/123
    match = window.location.hash.match(/#\/courses\/(\d+)/);
    if (match) {
      console.log('[XMU Downloader Inline] Found course ID in hash:', match[1]);
      return match[1];
    }
    
    // 方法4: 从查询参数中提取 ?course_id=123 或 ?courseId=123
    match = url.match(/[?&]course[_-]?id=(\d+)/i);
    if (match) {
      console.log('[XMU Downloader Inline] Found course ID in query:', match[1]);
      return match[1];
    }
    
    // 方法5: 从页面DOM中查找课程信息
    try {
      // 优先从DOM中查找courseId输入框（最可靠）
      const courseIdInput = document.getElementById('courseId') || document.querySelector('input[name="courseId"]') || document.querySelector('input[id*="course"][id*="Id"]');
      if (courseIdInput && courseIdInput.value) {
        console.log('[XMU Downloader Inline] Found course ID in DOM input:', courseIdInput.value);
        return courseIdInput.value;
      }
      
      // 尝试从meta标签中获取
      const metaCourse = document.querySelector('meta[name="course-id"]');
      if (metaCourse && metaCourse.content) {
        console.log('[XMU Downloader Inline] Found course ID in meta:', metaCourse.content);
        return metaCourse.content;
      }
      
      // 尝试从页面元素的data属性中获取
      const courseElement = document.querySelector('[data-course-id]');
      if (courseElement) {
        const courseId = courseElement.getAttribute('data-course-id');
        console.log('[XMU Downloader Inline] Found course ID in element:', courseId);
        return courseId;
      }
      
      // 尝试从全局变量中获取（如果网站使用）
      if (window.ENV && window.ENV.course_id) {
        console.log('[XMU Downloader Inline] Found course ID in window.ENV:', window.ENV.course_id);
        return String(window.ENV.course_id);
      }
      
      if (window.courseId) {
        // courseId可能是DOM元素或值
        let courseIdValue = window.courseId;
        if (typeof courseIdValue === 'object' && courseIdValue.value) {
          // 如果是DOM元素，提取value属性
          courseIdValue = courseIdValue.value;
        } else if (typeof courseIdValue === 'object' && courseIdValue.getAttribute) {
          // 尝试getAttribute
          courseIdValue = courseIdValue.getAttribute('value');
        }
        console.log('[XMU Downloader Inline] Found course ID in window.courseId:', courseIdValue);
        return String(courseIdValue);
      }
    } catch (e) {
      console.warn('[XMU Downloader Inline] Error extracting from DOM:', e);
    }
    
    // 方法6: 从当前activity ID推断 - 先获取活动信息，再查询其所属课程
    const activityId = extractActivityIdFromUrl();
    if (activityId) {
      console.log('[XMU Downloader Inline] Found activity ID, will try to get course from activity:', activityId);
      // 返回特殊标记，后续通过API查询
      return `activity:${activityId}`;
    }
    
    console.warn('[XMU Downloader Inline] Could not extract course ID');
    return null;
  }
  
  // 从URL中提取活动ID（辅助函数）
  function extractActivityIdFromUrl() {
    const url = window.location.href;
    
    // 从hash中提取activity ID
    let match = window.location.hash.match(/#\/(\d+)/);
    if (match) return match[1];
    
    // 从路径中提取
    match = url.match(/\/activities\/(\d+)/);
    if (match) return match[1];
    
    match = url.match(/learning-activity\/[^#]*#\/(\d+)/);
    if (match) return match[1];
    
    return null;
  }
  
  // 获取课程结构
  async function fetchCourseStructure(courseId) {
    // 如果是通过活动ID推断的，先查询活动所属课程
    if (courseId && courseId.startsWith('activity:')) {
      const activityId = courseId.replace('activity:', '');
      console.log('[XMU Downloader Inline] Getting course from activity:', activityId);
      
      try {
        const activityUrl = `https://lnt.xmu.edu.cn/api/activities/${activityId}`;
        const activityResponse = await fetch(activityUrl, { credentials: 'include' });
        
        if (activityResponse.ok) {
          const activityData = await activityResponse.json();
          console.log('[XMU Downloader Inline] Activity data:', activityData);
          
          // 从活动数据中提取课程ID
          if (activityData.course_id) {
            courseId = String(activityData.course_id);
            console.log('[XMU Downloader Inline] Found course ID from activity:', courseId);
          } else if (activityData.context && activityData.context.course_id) {
            courseId = String(activityData.context.course_id);
            console.log('[XMU Downloader Inline] Found course ID from activity context:', courseId);
          } else {
            throw new Error('无法从活动信息中获取课程ID');
          }
        }
      } catch (error) {
        console.error('[XMU Downloader Inline] Error fetching activity:', error);
        throw new Error('无法获取活动信息：' + error.message);
      }
    }
    
    // 首先尝试获取课程的模块列表
    const modulesUrl = `https://lnt.xmu.edu.cn/api/courses/${courseId}/modules`;
    console.log('[XMU Downloader Inline] Fetching modules:', modulesUrl);
    
    try {
      const response = await fetch(modulesUrl, {
        credentials: 'include'
      });
      
      if (!response.ok) {
        throw new Error(`获取课程模块失败 (HTTP ${response.status})`);
      }
      
      const data = await response.json();
      console.log('[XMU Downloader Inline] Modules data:', data);
      console.log('[XMU Downloader Inline] Raw modules array:', data.modules);
      
      // 输出第一个模块的详细信息作为示例
      if (data.modules && data.modules.length > 0) {
        console.log('[XMU Downloader Inline] First module sample:', JSON.stringify(data.modules[0], null, 2));
      }
      
      // 解析模块数据
      const modules = parseModulesData(data);
      
      return { modules, courseId };
    } catch (error) {
      console.error('[XMU Downloader Inline] Error fetching course structure:', error);
      
      // 如果modules API失败，尝试使用替代API
      console.log('[XMU Downloader Inline] Trying alternative API...');
      try {
        const altUrl = `https://lnt.xmu.edu.cn/api/courses/${courseId}`;
        const altResponse = await fetch(altUrl, { credentials: 'include' });
        
        if (altResponse.ok) {
          const courseData = await altResponse.json();
          console.log('[XMU Downloader Inline] Course data from alternative API:', courseData);
          
          // 尝试解析课程数据获取模块信息
          const modules = parseModulesData(courseData);
          if (modules.length > 0) {
            return { modules, courseId };
          }
        }
      } catch (altError) {
        console.error('[XMU Downloader Inline] Alternative API also failed:', altError);
      }
      
      throw error;
    }
  }
  
  // 解析模块数据
  function parseModulesData(data) {
    const modules = [];
    const items = data.modules || data.items || data || [];
    
    console.log('[XMU Downloader Inline] Parsing modules data, found', items.length, 'modules');
    
    items.forEach((item, index) => {
      console.log(`[XMU Downloader Inline] Module ${index} RAW:`, JSON.stringify(item, null, 2));
      console.log(`[XMU Downloader Inline] Module ${index} keys:`, Object.keys(item));
      
      const module = {
        id: item.id,
        name: item.name || item.title || `模块 ${index + 1}`,
        items: []
      };
      
      // 检查多种可能的items字段名
      const itemsArray = item.items || item.activities || item.contents || item.modules_items || [];
      console.log(`[XMU Downloader Inline] Module "${module.name}" items field:`, itemsArray ? `found ${itemsArray.length} items` : 'NO ITEMS FIELD');
      
      // 解析模块中的活动
      if (itemsArray && Array.isArray(itemsArray) && itemsArray.length > 0) {
        console.log(`[XMU Downloader Inline] Module "${module.name}" has ${itemsArray.length} items`);
        
        itemsArray.forEach((activity, actIdx) => {
          console.log(`[XMU Downloader Inline]   Item ${actIdx} RAW:`, JSON.stringify(activity, null, 2));
          
          if (activity.type === 'SubHeader') {
            // 子标题
            module.items.push({
              type: 'subheader',
              name: activity.title || activity.name
            });
          } else if (activity.content_id) {
            // 活动项
            const activityItem = {
              type: 'activity',
              id: activity.content_id,
              name: activity.title || activity.name || '未命名活动',
              activityType: activity.type
            };
            console.log(`[XMU Downloader Inline]     -> Added activity: ${activityItem.name} (ID: ${activityItem.id})`);
            module.items.push(activityItem);
          } else if (activity.id && activity.type && activity.type !== 'SubHeader') {
            // 尝试使用activity.id作为content_id
            const activityItem = {
              type: 'activity',
              id: activity.id,
              name: activity.title || activity.name || '未命名活动',
              activityType: activity.type
            };
            console.log(`[XMU Downloader Inline]     -> Added activity (using id): ${activityItem.name} (ID: ${activityItem.id})`);
            module.items.push(activityItem);
          } else {
            console.log(`[XMU Downloader Inline]     -> Skipped item:`, activity);
          }
        });
      } else {
        console.warn(`[XMU Downloader Inline] Module "${module.name}" has NO items or empty items array!`);
        console.warn(`[XMU Downloader Inline] Module structure:`, item);
      }
      
      console.log(`[XMU Downloader Inline] Module "${module.name}" processed with ${module.items.length} items`);
      modules.push(module);
    });
    
    console.log('[XMU Downloader Inline] Total modules parsed:', modules.length);
    console.log('[XMU Downloader Inline] Modules structure:', modules);
    
    return modules;
  }
  
  // 扫描所有活动的文件
  async function scanAllActivities(courseStructure) {
    const allFiles = [];
    const activityIds = [];
    
    console.log('[XMU Downloader Inline] Course structure modules:', courseStructure.modules);
    
    // 收集所有活动ID
    courseStructure.modules.forEach(module => {
      console.log(`[XMU Downloader Inline] Processing module: ${module.name} (${module.items.length} items)`);
      
      module.items.forEach(item => {
        if (item.type === 'activity' && item.id) {
          activityIds.push({
            id: item.id,
            moduleId: module.id,
            moduleName: module.name,
            activityName: item.name
          });
          console.log(`[XMU Downloader Inline]   -> Activity added: ${item.name} (ID: ${item.id})`);
        } else {
          console.log(`[XMU Downloader Inline]   -> Item skipped: ${item.type} - ${item.name || 'unnamed'}`);
        }
      });
    });
    
    console.log('[XMU Downloader Inline] Total activities to scan:', activityIds.length);
    
    if (activityIds.length === 0) {
      console.warn('[XMU Downloader Inline] No activities found in modules! Trying alternative approach...');
      
      // 备用方案：尝试直接获取课程的所有活动
      try {
        const courseActivitiesUrl = `https://lnt.xmu.edu.cn/api/courses/${courseStructure.courseId}/activities`;
        console.log('[XMU Downloader Inline] Fetching activities directly:', courseActivitiesUrl);
        
        const activitiesResponse = await fetch(courseActivitiesUrl, { credentials: 'include' });
        if (activitiesResponse.ok) {
          const activitiesData = await activitiesResponse.json();
          console.log('[XMU Downloader Inline] Direct activities data:', activitiesData);
          
          // 尝试从不同的可能字段中提取活动
          const activities = activitiesData.activities || activitiesData.items || activitiesData || [];
          console.log('[XMU Downloader Inline] Found', activities.length, 'activities via direct API');
          
          activities.forEach(activity => {
            if (activity.id) {
              activityIds.push({
                id: activity.id,
                moduleName: '课程活动',
                activityName: activity.name || activity.title || `活动 ${activity.id}`
              });
            }
          });
          
          console.log('[XMU Downloader Inline] Total activities after alternative scan:', activityIds.length);
        }
      } catch (altError) {
        console.error('[XMU Downloader Inline] Alternative activities fetch failed:', altError);
      }
      
      if (activityIds.length === 0) {
        console.warn('[XMU Downloader Inline] Still no activities found!');
        return allFiles;
      }
    }
    
    // 批量获取文件（限制并发数）
    const batchSize = 5;
    for (let i = 0; i < activityIds.length; i += batchSize) {
      const batch = activityIds.slice(i, i + batchSize);
      const promises = batch.map(activity => 
        fetchActivityFiles(activity.id, activity.moduleId, activity.moduleName, activity.activityName)
      );
      
      const results = await Promise.allSettled(promises);
      results.forEach((result, index) => {
        if (result.status === 'fulfilled' && result.value.length > 0) {
          allFiles.push(...result.value);
        }
      });
      
      // 更新进度
      const progress = Math.min(i + batchSize, activityIds.length);
      const statusDiv = panel.querySelector('#xmu-downloader-status');
      if (statusDiv) {
        statusDiv.textContent = `正在扫描... (${progress}/${activityIds.length} 个活动)`;
      }
      
      // 避免请求过快
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    
    return allFiles;
  }
  
  // 获取单个活动的文件
  async function fetchActivityFiles(activityId, moduleId, moduleName, activityName) {
    try {
      const apiUrl = `https://lnt.xmu.edu.cn/api/activities/${activityId}/upload_references`;
      const response = await fetch(apiUrl, {
        credentials: 'include'
      });
      
      if (!response.ok) {
        return [];
      }
      
      const data = await response.json();
      const references = data.referances || data.references || data.value || [];
      
      return references.map(ref => ({
        id: ref.id || ref.reference_id,
        name: ref.name || ref.reference_name || ref.title || '未命名文件',
        moduleId: moduleId,
        moduleName: moduleName,
        activityId: activityId,
        activityName: activityName
      }));
    } catch (error) {
      console.error(`[XMU Downloader Inline] Error fetching files for activity ${activityId}:`, error);
      return [];
    }
  }
  
  // 渲染课程树形结构
  function renderCourseTree(courseData) {
    let html = '<div class="xmu-course-tree">';
    
    // 保持原始模块-活动结构，不重新分组
    const filesByModuleActivity = {};
    courseData.files.forEach(file => {
      const moduleId = file.moduleId || 'other';
      const moduleName = file.moduleName || '其他';
      const activityId = file.activityId || 'unclassified';
      const activityName = file.activityName || '未分类';
      
      if (!filesByModuleActivity[moduleId]) {
        filesByModuleActivity[moduleId] = {
          name: moduleName,
          activities: {}
        };
      }
      
      if (!filesByModuleActivity[moduleId].activities[activityId]) {
        filesByModuleActivity[moduleId].activities[activityId] = {
          name: activityName,
          files: []
        };
      }
      
      filesByModuleActivity[moduleId].activities[activityId].files.push(file);
    });
    
    // 渲染树形结构 - 保持原始层级
    Object.keys(filesByModuleActivity).forEach(moduleId => {
      const moduleData = filesByModuleActivity[moduleId];
      const moduleName = moduleData.name;
      const activities = moduleData.activities;
      
      // 计算模块中的文件总数
      const moduleFileCount = Object.values(activities).reduce((sum, act) => sum + act.files.length, 0);
      
      html += `
        <div class="xmu-module">
          <div class="xmu-module-header">
            <input type="checkbox" class="xmu-module-checkbox" data-module-id="${escapeHtml(moduleId)}">
            <span class="xmu-module-toggle">▶</span>
            <span class="xmu-module-name">${escapeHtml(moduleName)} (${moduleFileCount})</span>
          </div>
          <div class="xmu-module-content">
      `;
      
      Object.keys(activities).forEach(activityId => {
        const activityData = activities[activityId];
        const activityName = activityData.name;
        const files = activityData.files;
        
        html += `
          <div class="xmu-activity">
            <div class="xmu-activity-header">
              <input type="checkbox" class="xmu-activity-checkbox" data-activity-id="${escapeHtml(activityId)}" data-module-id="${escapeHtml(moduleId)}">
              <span class="xmu-activity-toggle">▶</span>
              <span class="xmu-activity-name">${escapeHtml(activityName)} (${files.length})</span>
            </div>
            <div class="xmu-activity-content">
        `;
        
        files.forEach(file => {
          html += `
            <div class="xmu-file-item-tree">
              <input type="checkbox" class="xmu-file-checkbox" data-file-id="${file.id}" data-module-id="${escapeHtml(moduleId)}" data-activity-id="${escapeHtml(activityId)}">
              <span class="xmu-file-name" title="${escapeHtml(file.name)}">${escapeHtml(file.name)}</span>
            </div>
          `;
        });
        
        html += `
            </div>
          </div>
        `;
      });
      
      html += `
          </div>
        </div>
      `;
    });
    
    html += '</div>';
    
    // 添加批量操作按钮
    const selectedCount = selectedFiles.size;
    html += `
      <div class="xmu-batch-actions">
        <button class="xmu-select-all-btn" id="xmu-select-all">全选</button>
        <button class="xmu-deselect-all-btn" id="xmu-deselect-all">取消全选</button>
        <button class="xmu-download-selected-btn" id="xmu-download-selected" ${selectedCount === 0 ? 'disabled' : ''}>
          下载选中 (${selectedCount})
        </button>
      </div>
    `;
    
    return html;
  }
  
  // 设置复选框事件
  function setupCheckboxEvents(container) {
    // 模块复选框
    container.querySelectorAll('.xmu-module-checkbox').forEach(checkbox => {
      checkbox.addEventListener('change', function() {
        const moduleId = this.getAttribute('data-module-id');
        const moduleContent = this.closest('.xmu-module').querySelector('.xmu-module-content');
        const activityCheckboxes = moduleContent.querySelectorAll('.xmu-activity-checkbox');
        const fileCheckboxes = moduleContent.querySelectorAll('.xmu-file-checkbox');
        
        activityCheckboxes.forEach(cb => cb.checked = this.checked);
        fileCheckboxes.forEach(cb => {
          cb.checked = this.checked;
          if (this.checked) {
            selectedFiles.add(cb.getAttribute('data-file-id'));
          } else {
            selectedFiles.delete(cb.getAttribute('data-file-id'));
          }
        });
        
        updateSelectedCount();
      });
    });
    
    // 活动复选框
    container.querySelectorAll('.xmu-activity-checkbox').forEach(checkbox => {
      checkbox.addEventListener('change', function() {
        const activityContent = this.closest('.xmu-activity').querySelector('.xmu-activity-content');
        const fileCheckboxes = activityContent.querySelectorAll('.xmu-file-checkbox');
        
        fileCheckboxes.forEach(cb => {
          cb.checked = this.checked;
          if (this.checked) {
            selectedFiles.add(cb.getAttribute('data-file-id'));
          } else {
            selectedFiles.delete(cb.getAttribute('data-file-id'));
          }
        });
        
        updateSelectedCount();
      });
    });
    
    // 文件复选框
    container.querySelectorAll('.xmu-file-checkbox').forEach(checkbox => {
      checkbox.addEventListener('change', function() {
        const fileId = this.getAttribute('data-file-id');
        if (this.checked) {
          selectedFiles.add(fileId);
        } else {
          selectedFiles.delete(fileId);
        }
        updateSelectedCount();
      });
    });
    
    // 模块/活动折叠切换
    container.querySelectorAll('.xmu-module-toggle').forEach(toggle => {
      toggle.addEventListener('click', function() {
        const moduleContent = this.closest('.xmu-module').querySelector('.xmu-module-content');
        moduleContent.classList.toggle('collapsed');
        this.textContent = moduleContent.classList.contains('collapsed') ? '▶' : '▼';
      });
    });
    
    container.querySelectorAll('.xmu-activity-toggle').forEach(toggle => {
      toggle.addEventListener('click', function() {
        const activityContent = this.closest('.xmu-activity').querySelector('.xmu-activity-content');
        activityContent.classList.toggle('collapsed');
        this.textContent = activityContent.classList.contains('collapsed') ? '▶' : '▼';
      });
    });
    
    // 全选/取消全选
    const selectAllBtn = container.querySelector('#xmu-select-all');
    const deselectAllBtn = container.querySelector('#xmu-deselect-all');
    
    if (selectAllBtn) {
      selectAllBtn.addEventListener('click', () => {
        container.querySelectorAll('.xmu-file-checkbox').forEach(cb => {
          cb.checked = true;
          selectedFiles.add(cb.getAttribute('data-file-id'));
        });
        container.querySelectorAll('.xmu-module-checkbox, .xmu-activity-checkbox').forEach(cb => {
          cb.checked = true;
        });
        updateSelectedCount();
      });
    }
    
    if (deselectAllBtn) {
      deselectAllBtn.addEventListener('click', () => {
        container.querySelectorAll('.xmu-file-checkbox').forEach(cb => {
          cb.checked = false;
        });
        container.querySelectorAll('.xmu-module-checkbox, .xmu-activity-checkbox').forEach(cb => {
          cb.checked = false;
        });
        selectedFiles.clear();
        updateSelectedCount();
      });
    }
  }
  
  // 更新选中文件数量
  function updateSelectedCount() {
    const downloadSelectedBtn = panel.querySelector('#xmu-download-selected');
    if (downloadSelectedBtn) {
      downloadSelectedBtn.textContent = `下载选中 (${selectedFiles.size})`;
      downloadSelectedBtn.disabled = selectedFiles.size === 0;
    }
  }
  
  // 下载选中的文件
  function downloadSelectedFiles(button) {
    if (selectedFiles.size === 0) {
      return;
    }
    
    console.log('[XMU Downloader Inline] Downloading selected files:', selectedFiles.size);
    
    button.disabled = true;
    const originalText = button.textContent;
    
    let completed = 0;
    const total = selectedFiles.size;
    const filesToDownload = filesData.filter(file => selectedFiles.has(String(file.id)));
    
    filesToDownload.forEach((file, index) => {
      setTimeout(() => {
        chrome.runtime.sendMessage({
          type: 'DOWNLOAD_FILE',
          fileId: file.id,
          fileName: file.name
        }, response => {
          completed++;
          button.textContent = `下载中... (${completed}/${total})`;
          
          if (completed === total) {
            button.textContent = '全部完成';
            setTimeout(() => {
              button.textContent = originalText;
              button.disabled = false;
            }, 3000);
          }
        });
      }, index * 500);
    });
  }

  // 暴露扫描函数供外部调用
  window.scanEntireCourse = scanEntireCourse;
  window.XMUDebug = {
    extractCourseId: extractCourseId,
    extractActivityIdFromUrl: extractActivityIdFromUrl,
    scanCourseWithId: scanCourseWithId,
    getCourseData: () => courseData,
    getFilesData: () => filesData,
    // 调试用：直接查看API返回的原始数据
    fetchCourseModules: async (courseId) => {
      const url = `https://lnt.xmu.edu.cn/api/courses/${courseId}/modules`;
      const response = await fetch(url, { credentials: 'include' });
      const data = await response.json();
      console.log('Raw modules data:', data);
      return data;
    }
  };

  console.log('[XMU Downloader Inline] Type XMUDownloaderTest() to manually trigger file detection');
  console.log('[XMU Downloader Inline] Type XMUDebug.extractCourseId() to test course ID extraction');
  console.log('[XMU Downloader Inline] Type scanEntireCourse() to manually trigger course scan');
  console.log('[XMU Downloader Inline] Type XMUDebug.fetchCourseModules(courseId) to view raw API data');
})();

