function main() {
   // main app functionality
    document.addEventListener('keydown', e => {
      if (e.ctrlKey && e.code == 'KeyS') {
        e.preventDefault()
        saveCurrent()
      }
      if (e.ctrlKey && e.code == 'KeyB') {
        e.preventDefault()
        toggleBookmark()
      }
      if (e.ctrlKey && e.code == 'KeyR') {
        e.preventDefault()
        reloadCurrent()
      }
      if (e.ctrlKey && e.code == 'KeyM') {
        e.preventDefault()
        lastEdit()
      }
      if (e.code == 'F5' && !(event.shiftKey || e.altKey || e.ctrlKey)) {
        e.preventDefault()
        run_debug()
      }
      if (e.code == 'F9' && !(event.shiftKey || e.altKey || e.ctrlKey)) {
        e.preventDefault()
        build_debug()
      }
      if (e.code == 'F8' && !(event.shiftKey || e.altKey || e.ctrlKey)) {
        e.preventDefault()
        test_app()
      }
    })
    
    window.onbeforeunload = function(e) {
        var ev = e || window.event;
        autosave()
        if (STORE_TABS)
            storeTabs()
        storeBookmarks()
        if (AUTOSAVE)
            return false
        e.preventDefault(); // trigger to show confirmation dialof
        const msg = 'Make sure to save your work before reloading the page or to navigate out'
        // For IE and Firefox
        if (ev) {
            ev.returnValue = msg
        }
        return msg
    }
    
    if(document.addEventListener) document.addEventListener("visibilitychange", autosave)
    
    document.getElementById('commandarea').addEventListener("focus", (event) => { if (preventAutoSave) preventAutoSave = false; else autosave() }) // can be an overhead and a race condition
    
    document.addEventListener('copy', function(event) {
        if (!document.querySelector('#cpySpec').classList.contains('marked'))
            return
        // Get the selected text
        let selectedText = window.getSelection().toString();
        
        // Modify the text
        const lines = selectedText.split(/\r?\n/);
        let modifiedText = ''
        for (const line of lines) {
            const len = line.length
            var i=0
            var frstBl = true
            for (; i<len; ++i) {
                const char = line.charAt(i)
                if (char >= '0' && char <= '9' || char == '+' || char == '-' || char == '~' || char == '|') {
                    continue
                }
                if (frstBl && char == ' ') {
                    frstBl = false
                    continue
                }
                break
            }
            if (i > 0) {
                if (len > i && line.charAt(i) == ' ')
                    i++
                modifiedText += line.slice(i)
            } else {
                modifiedText += line
            }
            modifiedText += '\n'
        }
        
        // Set the modified data to the clipboard
        event.clipboardData.setData('text/plain', modifiedText);
        
        // Prevent the default copy action
        event.preventDefault(); 
        
        //console.log("Copied modified text via event listener: " + modifiedText);
    })
        
    if (UID) {
        wsSession = 'webId-' + UID
    } else {
        wsSession = 'webId-' + makeid(12) // only allowed chars in HTTP header
    }
    
    var langTools = ace.require("ace/ext/language_tools");
    
    loadSettings()
    
    vcsStatus()
    
    loadBookmarks()
    
    var customCompleter = {
        getCompletions: function(editor, session, pos, prefix, callback) {
            // Implement logic to generate suggestions based on 'prefix'
            // For example:
            if (prefix.length === 0) {
                return callback(null, []);
            }
            var suggestions = [];
            for (el of projectKWs) {
                if (el.startsWith(prefix)) {
                    suggestions.push({name: el, value: el + "()", score: 100, meta: "xref"})
                }
            }
            callback(null, suggestions);
        }
    };
    langTools.addCompleter(customCompleter);
    
    document.addEventListener("mouseup", draggingEnd)
    document.addEventListener("mousemove", draggingAct)
}

function getVersion() {
    return '1.14.01.129'
}

let dragging = false;
var lines

function draggingEnd() {
    if (dragging) {
        dragging = false;
        document.body.style.cursor = "default";
    }
}

function draggingAct(e) {
    if (!dragging) return;
    const editor_tab = document.querySelector('input[name="tabs"]:checked')
    if (editor_tab) {
        const tabId = editor_tab.id
        const divider = document.getElementById("divider-horiz"+tabId);
        if (divider) { // horizontal splet
           const topPane = document.getElementById("top"+tabId);
        
            //var lines 
            const newHeight = e.clientY;
            const topOffset = topPane.getBoundingClientRect().top
            topPane.style.height = (newHeight-topOffset) + "px";
            // adjust editor maxlines for both
            
            const topLines = (newHeight-topOffset) / EDITORS[tabId]['editor'].renderer.lineHeight
            //console.log("top:"+topLines+ " of "+lines)
            if (lines > topLines) {
                EDITORS[tabId]['editor'].setOption('maxLines', topLines)
                EDITORS[tabId]['editor2'].setOption('maxLines', lines -2 - topLines)
            }
        } else {
            const splitter = document.getElementById("divider"+tabId);
            if (splitter) {
                const leftPane = document.getElementById("top"+tabId);
                const newWidth = e.clientX;
                const leftOffset = leftPane.getBoundingClientRect().left
                leftPane.style.width = (newWidth-leftOffset) + "px";
            }
        }
    }
}

function populateProjectTree() {
     // populate file tree
    ajax.get({url:"./rustcgi?mode=tree&session="+encodeURIComponent(SESSION), success: render_tree})
}

function render_tree(tree) {
    const dw = document.querySelector('.left-tree')
    dw.innerHTML = ''
     // reset lock
    lockLoad = false
    renderTree([tree], dw, true)
}

function loadSettings() {
    ajax.get({url:"./rustcgi?mode=settings-project&session="+encodeURIComponent(SESSION), success: function(load) {
             // document.getElementById("place").value = load.project_home
              HOME_LEN = load.home_len
              if (load && load.theme)
                  THEME = load.theme
              if (load && load.autosave)
                  AUTOSAVE = 'yes' == load.autosave
              else
                  AUTOSAVE = false
              if (load && load.persist_tabs)
                  STORE_TABS = 'yes' == load.persist_tabs
              else
                  STORE_TABS = false
              if (load && load.project_home)
                   PROJECT_HOME = load.project_home
              if (load && load.ai_server_url)
                   AI_SERVER_URL = load.ai_server_url
              if (load && load.project_config) {
                  PROJ_CONF = JSON.parse(load.project_config);
              }
              if (load && load.colapsed_dirs)
                  COLAPSED_DIRS = load.colapsed_dirs
              if (load && load.src_dir)
                  SRC_DIR= load.src_dir
              if (load && load.ed_font)
                  ED_FONT= load.ed_font
              if (load && load.format_on_save)
                  FORMAT_ON_SAVE= load.format_on_save
              // TODO other inits
              populateProjectTree()
              if (STORE_TABS)
                  loadTabs()
              loadNotepad() 
              if (load && load.proj_conf)
                PROJ_CONF = load.proj_conf
              loadProjConf()
              ws_setup()
              ws_term_connect()
              if (!load.project_home)
                 showSettings()
          }, fail: function(cc, err) {
              ws_setup()
              ws_term_connect()
          }})
}

function render_editor(edittab, path) { // path is already normalized to OS style
    const tabs = document.querySelector('.tabs')
    if (tabs.children.length == 0)
       tabs.innerHTML = edittab
    else {
        tabs.lastElementChild.insertAdjacentHTML(
            'afterend', edittab)
    }
    var editor = ace.edit("editor"+path)
    if (THEME == '')
        THEME = 'light'
    editor.setTheme("ace/theme/"+EDITOR_THEME[THEME])
    let ext = path.split('.').pop()
    ext = ext.toLowerCase()
    if (EDITOR_MODE[ext])
        editor.session.setMode("ace/mode/"+EDITOR_MODE[ext])
    editor.setAutoScrollEditorIntoView(false)
    if (ext == 'txt' || ext == 'md')
        editor.setOption("spellcheck", true)
    //editor.setFontSize(16)
    let options = {
        fontSize: "12pt",
        enableBasicAutocompletion: true, // Enables basic autocompletion
        enableSnippets: true,            // Enables code snippets
        enableLiveAutocompletion: true
    }
    if (ED_FONT && ED_FONT != '') {
        const FontAndSize = ED_FONT.split(":", 2)
        options.fontFamily = FontAndSize[0]
        if (FontAndSize.length == 2 && FontAndSize[1] != '')
            options.fontSize = FontAndSize[1]
    }
    editor.setOptions(options)
    editor.resize()
    const editorArea = document.querySelector('div.center-pane');
    const viewportHeight = editorArea.getBoundingClientRect().height
    let lines = viewportHeight / editor.renderer.lineHeight
    if (lines > 4) {
        lines = lines - 2
    } else if (lines == 0) {
        lines = 3
    }
    //console.log("lines calc:"+lines)
    editor.setOption('maxLines', lines) // was Infinity)
    const data = editor.getValue()
    const dataSize = data.length
    const crc = crc32(data)
    //console.log("crc:"+crc)
    EDITORS[path] = {'editor':editor, 'size':dataSize, 'crc':crc}
}

function render_editor_js(json) {
    let tabId = getEditTabId(json.path)

    const tab = `<input type="radio" name="tabs" id="${htmlAttrEncode(tabId)}" checked="checked" data-modified="${json.modified}">
      <label for="${htmlAttrEncode(tabId)}" title="${htmlAttrEncode(json.path)}">${htmlEncode(json.name)}</label>
      <div class="tab">
         <pre id="editor${htmlAttrEncode(tabId)}">
${htmlEncode(json.content)}</pre>
      </div>`
    render_editor(tab, tabId) //json.path)
}

function render_editor_js_split(json,horiz) {
    let tabId = getEditTabId(json.path)
    const spliDir = horiz?'column':'row'
    const spliDim = horiz?'height:100%':'width:100%'
    const spliIniDim = horiz?'':'style="width: 50%;"'
    const spliDiv = horiz?'-horiz':''
    const spliMar = horiz?'style="margin-bottom:0;"':''
    const spliMar2 = horiz?'style="margin-top:0;"':''
    const tab = `<input type="radio" name="tabs" id="${htmlAttrEncode(tabId)}" checked="checked" data-modified="${json.modified}">
      <label for="${htmlAttrEncode(tabId)}" title="${htmlAttrEncode(json.path)}">${htmlEncode(json.name)}</label>
      <div class="tab">
      <div style="flex-direction: ${spliDir};display: flex;${spliDim};">
      <div class="pane" id="top${htmlAttrEncode(tabId)}" ${spliIniDim}>
         <pre id="editor${htmlAttrEncode(tabId)}" ${spliMar}>
${htmlEncode(json.content)}</pre></div>
      <div class="divider${spliDiv}" id="divider${spliDiv}${htmlAttrEncode(tabId)}"></div>
      <div class="pane" style="flex: 1;">
         <pre id="mir-editor${htmlAttrEncode(tabId)}" ${spliMar2}>
${htmlEncode(json.content)}</pre></div></div>
      </div>`
    render_editor(tab, tabId)
    add_editor(tabId, horiz)
    // probably store in lastActive (document.activeElement) and then use in a decision which split pane use for bookmarking
    document.getElementById("editor"+tabId).addEventListener("focusout", function(e) {
        //console.log(`Field top/left ${e.target.name} lost focus`);
        const currCur = EDITORS[tabId].editor2.getCursorPosition()
        EDITORS[tabId]['editor2'].setValue( EDITORS[tabId]['editor'].getValue())
        EDITORS[tabId].editor2.gotoLine(currCur.row+1, currCur.column, true)
    });
    document.getElementById("mir-editor"+tabId).addEventListener("focusout", function(e) {
        //console.log(`Field bottom/right ${e.target.name} lost focus`);
        const currCur = EDITORS[tabId].editor.getCursorPosition()
        EDITORS[tabId]['editor'].setValue( EDITORS[tabId]['editor2'].getValue())
        EDITORS[tabId].editor.gotoLine(currCur.row+1, currCur.column, true)
        //EDITORS[tabId]['editor'].selection.clearSelection()
    });
    // TODO only one mouse handler is set
    // it works with current tab accordingly its orientation set
    
    if (horiz) {
        const divider = document.getElementById("divider-horiz"+tabId);
          const topPane = document.getElementById("top"+tabId);
        
          //var lines
        
          divider.addEventListener("mousedown", () => {
            dragging = true;
            const editorArea = document.querySelector('div.center-pane');
            const viewportHeight = editorArea.getBoundingClientRect().height
            lines = viewportHeight / EDITORS[tabId]['editor'].renderer.lineHeight
            if (lines > 4) {
                lines = lines - 2
            } else if (lines == 0) {
                lines = 3
            }
            document.body.style.cursor = "row-resize";
          });
    } else {
        const splitter = document.getElementById("divider"+tabId);
        const leftPane = document.getElementById("top"+tabId);
        splitter.addEventListener("mousedown", () => {
            dragging = true;
            document.body.style.cursor = "col-resize";
        });
    }
}

function add_editor(path,horiz) { // path is already normalized to OS style
    var editor = ace.edit("mir-editor"+path)
    if (THEME == '')
        THEME = 'light'
    editor.setTheme("ace/theme/"+EDITOR_THEME[THEME])
    let ext = path.split('.').pop()
    ext = ext.toLowerCase()
    if (EDITOR_MODE[ext])
        editor.session.setMode("ace/mode/"+EDITOR_MODE[ext])
    editor.setAutoScrollEditorIntoView(false)
    if (ext == 'txt' || ext == 'md')
        editor.setOption("spellcheck", true)
    //editor.setFontSize(16)
    let options = {
        fontSize: "12pt",
        enableBasicAutocompletion: true, // Enables basic autocompletion
        enableSnippets: true,            // Enables code snippets
        enableLiveAutocompletion: true
    }
    if (ED_FONT && ED_FONT != '') {
        const FontAndSize = ED_FONT.split(":", 2)
        options.fontFamily = FontAndSize[0]
        if (FontAndSize.length == 2 && FontAndSize[1] != '')
            options.fontSize = FontAndSize[1]
    }
    editor.setOptions(options)
    editor.resize()
    const editorArea = document.querySelector('div.center-pane');
    const viewportHeight = editorArea.getBoundingClientRect().height
    var lines = viewportHeight / editor.renderer.lineHeight
    if (lines > 4) {
        lines = lines - 2
    } else if (lines == 0) {
        lines = 3
    }
    if (horiz) {
        lines /= 2
    }
    //console.log('lines:'+lines)
    editor.setOption('maxLines', lines) // was Infinity)
    EDITORS[path]['editor'].setOption('maxLines', lines)

    EDITORS[path]['editor2'] = editor
}


var lockLoad

function renderTree(data, parentElement, rootEl) {
  const ul = document.createElement('ul');
  parentElement.appendChild(ul);
  data.forEach((item) => {
      if (item.type == 'dead')
        return
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.textContent = item.name;
    span.className = item.type;
    if (item.modified) {
        if (item.size) { // TODO introduce global locale
            span.title = item.size.toLocaleString() + ' ' + new Date(item.modified * 1000).toLocaleString()
        } else
            span.title = new Date(item.modified * 1000).toLocaleString()
    }
    li.appendChild(span);
    if (rootEl) {
        const minSpan = document.createElement('span')
        minSpan.textContent = '🗕' 
        minSpan.style = 'float:right;cursor:pointer;'
        // add click toggleMinimize()
        minSpan.addEventListener("click", () => {
            const tree = document.querySelector('.left-tree')
            if (tree.style.maxWidth != '') {
                tree.style.maxWidth = ''
                minSpan.textContent = '🗕'
            } else {
                tree.style.maxWidth = '4em'
                minSpan.textContent = '⛶'
            }
        })
        li.appendChild(minSpan)
    }
    
    ul.appendChild(li);
    
    var path = [item.name]
    var pe = li.parentElement
    while (pe && (pe.tagName == 'UL' || pe.tagName == 'LI')) {
        if (pe.tagName == 'LI') 
           path.push(pe.firstChild.innerHTML)
        pe = pe.parentElement
    }
    path.pop()
    //path = decodeHtmlEntity(path)
    const pathstr = path.reverse().join('/')
    span.onclick = //li.addEventListener('click',
    function () {
        // possibly separate a file and a folder handlers
        if (item.type == 'file') {
            //alert(pathstr+' for '+item.name)
            const tab_item = document.getElementById(getEditTabId(pathstr))
            if (tab_item) {
                tab_item.checked = true
            } else if (!lockLoad) {
                lockLoad = true
               ajax.get({url:"./rustcgi?mode=editor-file&name="+encodeURIComponent(decodeHtmlEntity(item.name))+"&path="+encodeURIComponent(decodeHtmlEntity(pathstr))+
                 "&session="+encodeURIComponent(SESSION), success: function (json) { lockLoad = false; render_editor_js(json)},
                 fail: function(ecode,etext) {lockLoad = false;showErrorMessage(`File ${pathstr} can't be load /${etext}`)}})
            }
        } else if (item.type == 'folder') {
            for (var el of li.children) {
                if (el.tagName == 'UL') {
                    if (el.style.display == 'none')
                        el.style.display = 'block'
                    else
                       el.style.display = 'none'
                    break
                }
            }
          }
    }//)

    if (item.children && item.children.length > 0) {
        renderTree(item.children, li);
        if (COLAPSED_DIRS.includes(item.name) && item.type == 'folder') {
          for (child of li.children) {
              if (child.tagName == 'UL') {
                    child.style.display = 'none'
                    break
              }
          }
        }
    }
  });
}

function moveToLineInFile(path, line, col, failHandler, openFind) {
    const tabId = getEditTabId(path)
    const tab_item = document.getElementById(tabId)
    
    // TODO make it a function
    if (tab_item) {
        if (!EDITORS[tabId].editor2)
            saveEdit(tabId, EDITORS[tabId].editor)
        tab_item.checked = true
        EDITORS[tabId].editor.gotoLine(line, col, true)
        if (openFind) {
            ace.config.loadModule("ace/ext/searchbox", function(e) {e.Search(EDITORS[tabId].editor); EDITORS[tabId].editor.searchBox.show(openFind)});
        }
    } else if (!lockLoad) {
        lockLoad = true
        const name = path.split('/').pop()
        ajax.get({url:"./rustcgi?mode=editor-file&name="+encodeURIComponent(name)+"&path="+encodeURIComponent(path)+
             "&session="+encodeURIComponent(SESSION), success: function (json) { lockLoad = false; render_editor_js(json)
                const editor =  EDITORS[tabId].editor
                 editor.gotoLine(line, col, true)
                 if (openFind && openFind != '') {
                    ace.config.loadModule("ace/ext/searchbox", function(e) {e.Search(editor); editor.searchBox.show(openFind)});
                 }
             },
             fail: function(ecode, etext) {lockLoad = false; if (failHandler && failHandler instanceof Function) failHandler(path, line, col)}})
    }
}

function loadFileStack(stack) {
    if (stack.length == 0) {
        lockLoad = false
        return
    }
    var path = stack.pop()
    if (path == '') {
        lockLoad = false
        return
    }
    let colSep = path.lastIndexOf(':')
    var line = 1
    var col = 1
    var line2
    var col2
    let horiz
    // an entry has format - path[:line:col[(v|h)line2:col2]]
    if (colSep > 0) {
        // a potential problem if a path looks like dir1/dir2/somechars:somenum1:somenum2 and a position info just omitted
        col = Number(path.substring(colSep+1))
        path = path.substring(0, colSep)
        let lineSep = path.length - 1;

        while (lineSep >= 0 && /\d/.test(path[lineSep])) {
            lineSep--;
        }
        if (lineSep > 0) {
            line = Number(path.substring(lineSep+1))
            horiz = true
            switch (path[lineSep]) {
                case ':': 
                    path = path.substring(0, lineSep)
                    break;
                case 'v':
                    horiz = false
                case 'h':
                    path = path.substring(0, lineSep)
                    colSep = path.lastIndexOf(':')
                    if (colSep > 0) {
                        col2 = Number(path.substring(colSep+1))
                        path = path.substring(0, colSep)
                        lineSep = path.lastIndexOf(':')
                        if (lineSep > 0) {
                            line2 = Number(path.substring(lineSep+1))
                            path = path.substring(0, lineSep)
                        }
                    }
                    break;
                default: // broken pos info
                  loadFileStack(stack)
                  return
            }
        } else { // broken entry, skip
            loadFileStack(stack)
            return
        }
    }
    const name = path.split('/').pop()
    ajax.get({url:"./rustcgi?mode=editor-file&name="+encodeURIComponent(name)+"&path="+encodeURIComponent(path)+
         "&session="+encodeURIComponent(SESSION), success: function (json) { if (line2 && typeof horiz !== "undefined") render_editor_js_split(json, horiz); else render_editor_js(json)
             if (line2 && EDITORS[path].editor2) {
                 EDITORS[path].editor.gotoLine(line2+1, col2, true)
                 EDITORS[path].editor2.gotoLine(line+1, col, true)
             } else {
                 EDITORS[path].editor.gotoLine(line+1, col, true)
             }
             loadFileStack(stack)
         },
         fail: function(ecode, etext) { lockLoad = false }})
}

function isDataChanged(path) {
    const data = EDITORS[path]['editor'].getValue()
    const dataSize = data.length
    const crc = crc32(data)
    if (dataSize == EDITORS[path]['size'] && EDITORS[path]['crc'] == crc) {
        return false
    } else {
        return true
    }
}

function saveData(path, newpath, onsave) { // path is already in platform specific shape
    if (EDITORS[path]['editor2']) {
        if (document.getElementById("mir-editor"+path).contains(document.activeElement)) {
            const currCur = EDITORS[path].editor.getCursorPosition()
            EDITORS[path]['editor'].setValue( EDITORS[path]['editor2'].getValue())
            EDITORS[path].editor.gotoLine(currCur.row+1, currCur.column, true)
            //EDITORS[path]['editor'].selection.clearSelection();
        }
    }
    const data = EDITORS[path]['editor'].getValue()
    const dataSize = data.length
    const crc = crc32(data)
    const docTab = document.getElementById(path)
    if (newpath)
        path = newpath
    else { // check if file changed
        if (dataSize == EDITORS[path]['size']) {
            if (EDITORS[path]['crc'] == crc) {
                //console.log('file '+path+' is the same')
                if (onsave && typeof onsave === "function")
                     onsave(false) // do function on save anyway
                return false
            }
        }
        path = getEditPath(docTab)
    }
    
    const modified = docTab? docTab.dataset.modified:0
    const payload = 'mode=save&name='+encodeURIComponent(path)+'&data='+encodeURIComponent(data)+'&modified='+modified
        +"&session="+encodeURIComponent(SESSION)
    ajax.post({url:"./rustcgi", query: payload,
        success: function (resp) {
              let editId = getEditTabId (path) 
              if (resp.startsWith('Ok')) {
                 if (docTab)
                     docTab.dataset.modified = resp.substring(3)
                 if (EDITORS[editId]) {
                     EDITORS[editId]['size'] = dataSize
                     EDITORS[editId]['crc'] = crc
                 } else
                    console.log('an editor for ' + path + ' isn\'t set yet')
                 if (onsave && typeof onsave === "function")
                        onsave(true)
                 if (newpath || modified == 0)
                    refresh()
             } else {
                showErrorMessage('File '+path+' can\'t be saved, see the log for details: '+ resp)    
                if (EDITORS[editId]) {
                    EDITORS[editId]['editor'].setReadOnly(true)
                    if (EDITORS[editId]['editor2'])
                        EDITORS[editId]['editor2'].setReadOnly(true)
                } else
                    console.log('an editor for ' + path + ' isn\'t set yet')
             }
        },
        fail: function(code, reason) {
            showErrorMessage('File '+path+' can\'t be saved, see the log for details: '+ reason)
        }, respType:"html"})
    return true
}

function newFileTab(name, path) {
    let tabId = getEditTabId(path)

    const tab = '<input type="radio" name="tabs" id="'+htmlAttrEncode(tabId)+'" checked="checked" data-modified="0">' +
    '<label for="'+htmlAttrEncode(tabId)+'" title="'+htmlAttrEncode(path)+'">'+htmlEncode(name)+'</label>' +
   ' <div class="tab">' +
      '<pre id="editor'+htmlAttrEncode(tabId)+'">new</pre>' +
    '</div>'
    render_editor(tab, tabId)
}

function storeBookmarks() {
    let res = []
    const bookmarks = document.querySelector('#bookmarks')
    for (const child of bookmarks.children) {
        res.push({src:child.dataset.src,line:child.dataset.line,content:child.dataset.snip,comment:child.dataset.note})
    }
    ajax.post({url:"./rustcgi", query: 'mode=save-bookmark&session='+encodeURIComponent(SESSION)+'&bookmarks='+encodeURIComponent(JSON.stringify(res)),
        success: function (data) { 
                 // no check sucess since at exit
             }, respType:"html"})
}

function loadBookmarks() {
     ajax.get({url:"./rustcgi?mode=load-bookmark&session="+encodeURIComponent(SESSION), success: function(bookmarks) {
            const bookmarkList = document.querySelector('#bookmarks')
            bookmarks.sort((a, b) => a.src == b.src?a.line - b.line:a.src > b.src?1:-1 );
            for (const bookmark of bookmarks) {
                const bookmarkEl = document.createElement("LI");
                bookmarkEl.dataset.line = bookmark.line
                bookmarkEl.dataset.src = bookmark.src
                bookmarkEl.dataset.snip = bookmark.content
                bookmarkEl.dataset.note = bookmark.comment
                bookmarkEl.textContent = bookmark.src.split('/').pop() + ':' + bookmark.line + ' - ' + trimAndEllipsize(bookmark.content, 36)
                bookmarkEl.addEventListener("click", () => {
                    moveToLineInFile(bookmarkEl.dataset.src, bookmarkEl.dataset.line, 0, clearBookmark)
                });
                bookmarkList.appendChild(bookmarkEl)
            }
        }
    })
}

function clearBookmark(src, line, col) {
    const bookmarks = document.querySelector('#bookmarks')
    for (const child of bookmarks.children) {
        if (child.dataset.src == src && child.dataset.line == line) {
            bookmarks.removeChild(child)
            break
        }
    }
}

function loadNotepad() {
    //document.getElementById("projectnp").checked
    ajax.get({url:"./rustcgi?mode=loadnp&session=" + encodeURIComponent(SESSION), success: function(load) {
        document.getElementById("notepad").value = load 
    }, respType:"html"})  
}

function saveAllFiles() {
    let saved = false
    for(var key in EDITORS){
        if (key.indexOf('\t') < 0)
            saved |= saveData(key)
    }
    return saved
}

function autosave() {
    // set flag storing in progress and execute the devered command at the end of storing
    // TODO redo the code saving one by one 
    if (AUTOSAVE)
    // scan all opened editors
         Object.keys(EDITORS).forEach(key => saveData(key,null, () => {
             if (FORMAT_ON_SAVE) {
                 // potentionally document name can match some other element id 
                 reloadCurrent(document.getElementById(key))
             }
         }))
}

function loadTabs() {
    // assumes there is no opened tab
    if (EDITORS.size > 0)
        return
    ajax.get({url:"./rustcgi?mode=load-persist-tab&session="+encodeURIComponent(SESSION), success: function(load) {
        lockLoad =  true
        loadFileStack(load)
    }
    })
}

function storeTabs() {
    var tabPaths = ''
    for(var key in EDITORS){
        const currCur = EDITORS[key].editor.getCursorPosition()
        tabPaths += '\t' + key + ':' + currCur.row  + ':' + currCur.column
        if (EDITORS[key].editor2) {
            if (document.getElementById(`divider-horiz${key}`)) {
                tabPaths += 'h'
            } else {
                tabPaths += 'v'
            }
            const currCur2 = EDITORS[key].editor2.getCursorPosition()
            tabPaths += currCur2.row  + ':' + currCur2.column
        }
    }
    ajax.post({url:"./rustcgi", query: "mode=persist-tab&session="+encodeURIComponent(SESSION) +
        '&tabs='+encodeURIComponent(tabPaths) , success: function (data) { 
         if (!data.startsWith('Ok')) {
            showErrorMessage('An error occurred : ' + data)
         }
    }, respType:"html"})
}

function closeEditor(path) {
    EDITORS[path].editor.destroy();
    EDITORS[path].editor.container.remove();
    if (EDITORS[path].editor2) {
        EDITORS[path].editor2.destroy();
        EDITORS[path].editor2.container.remove();
    }
    delete  EDITORS[path]
    const r = document.getElementById(path)
    var removing_elements = [r]
    var next = r.nextSibling
    while (next.tagName != 'DIV') {
        removing_elements.push(next)
        next = next.nextSibling
    }
    next.remove()
    next = removing_elements.pop()
    while (next) {
       next.remove()
       next = removing_elements.pop()
    }
    // select some existing tab if any done in the caller
}

function closeAll() {
    //const tabs = document.querySelector('.tabs')
    for (editorId in EDITORS) {
        const tab = document.getElementById(editorId)
        if (tab) {
            if (isDataChanged(tab.id)) {
                if (confirm(`The content of ${getEditPath(tab)} has been changed, do you want to save it?`)) {
                   saveData(tab.id)
                }
            }
            closeEditor(tab.id)
        }
    }
}

function showErrorMessage(msg) {
    // show animated fixed position message line
    const bar = document.querySelector('.message-bar')
    const content = bar.querySelector('#message-content')
    content.textContent = msg
    preventAutoSave = true
    bar.show()
}

function getEditTabId(path) {
    // normalize path slashes
    if (WIN_SERVER) {
        path = path.replaceAll('\\', '/')
        // and path to upper case 
        path = path.toUpperCase()
    }
    return path
}

function getEditPath(editTab) {
    if (WIN_SERVER) {
       const nextSiblingEl = editTab.nextElementSibling;
        if (nextSiblingEl) {
            return nextSiblingEl.getAttribute('title');
        }
    }
    return editTab.id
}

// terminal specific
    var WS_TERM_URL
function extendURL(lineStr) {
    const urlRegex = /https?:\/\/[a-zA-Z0-9._~-]+[\:\d{1,3}]?[a-zA-Z0-9._~/-]*(?:\?(?:[a-zA-Z0-9._~%-]+=(?:[a-zA-Z0-9._~%+-]+)?&?)*)?(?:#[a-zA-Z0-9._~-]+)?/gm;
    return replaceWithGaps(lineStr,urlRegex,
    match => `<a href="${match}" target="_blank">${htmlEncode(match)}</a>`,
    gap => htmlEncode(gap)).replace(fileNameReg, (fileName) => {
        const matches = [...fileName.matchAll(fileNameReg)];
        if (matches.length > 0) {
            const file = matches[0].groups.file;
            const line = matches[0].groups.line;
            const col = matches[0].groups.col;
            var path = matches[0].groups.path
             if (WIN_SERVER)
                path = path.replaceAll('\\', '/') // to unified look 
            path = normalizePath(path)
            if (path.startsWith('/') || path.indexOf(':/') == 1 || path.indexOf(':\\') == 1) { // current OS root
                const projHomePos = path.indexOf(WIN_SERVER?PROJECT_HOME.replaceAll('\\', '/'):PROJECT_HOME)
                if (projHomePos == HOME_LEN)
                    path = path.substring(HOME_LEN + PROJECT_HOME.length+1)
                else {
                    return `<a href="/rustcgi/showsrc?src=${encodeURIComponent(path)}${encodeURIComponent(file)}&line=${line}&pos=${col}&theme=${EDITOR_THEME[THEME]}" target="${escape(file)}">${fileName}</a>`
                }
            }
           /* path = normalizePath(path, WIN_SERVER?'\\':'/')
            if (WIN_SERVER)
                path = path.replaceAll('\\', '\\\\') // to prevent escape */
            const extraPath = SRC_DIR==''?'':SRC_DIR + (WIN_SERVER?'\\\\':'/') //'src/'
            return `<a href="javascript:moveToLineInFile('${path}${extraPath}${file}',${line},${col})">${fileName}</a>`
        } else {
            return fileName // dead code
        }
    })
}
    
function ws_setup() {
    const sec = window.location.protocol === 'https:'?'s':''
    const port = location.port // 8443 for brutal use a different server
    const portExt = (sec == '' && port != 80 && port != '' || sec == 's' && port != 443 && port != '')?':'+port:''
    // PROJECT_HOME
    var project = SESSION
    if (!SESSION || SESSION == '')
        project = '-default-'
    else
      project = SESSION
    WS_TERM_URL = 
       //'ws'+sec+'://'+location.hostname+portExt+
       '/terminal/'+ encodeURIComponent(project) + '/' + wsSession + '?version=' + getVersion() 
      // + '&project=' + encodeURIComponent(SESSION)
    //console.log('ws url: '+ws_url)
}

let toastTimer;

function showToast(message) {
    const toast = document.getElementById("toast");

    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 1500);
}
// //////  Util methods
function getSelectionText(everywhere) {
    if (everywhere) {
        var text = "";
        if (window.getSelection) {
            text = window.getSelection().toString();
        } else if (document.selection && document.selection.type != "Control") {
            text = document.selection.createRange().text;
        }
        return text;
    } else {
        const editor_tab = document.querySelector('input[name="tabs"]:checked')
        if (editor_tab) {
            const editor = EDITORS[editor_tab.id].editor
            return editor.getSelectedText()
        }
    }
    return ''
}

function removeOptions(selectElement) {
   var i, L = selectElement.options.length - 1;
   for(i = L; i >= 0; i--) {
      selectElement.remove(i);
   }
}

var makeCRCTable = function(){
    var c;
    var crcTable = [];
    for(var n =0; n < 256; n++){
        c = n;
        for(var k =0; k < 8; k++){
            c = ((c&1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1));
        }
        crcTable[n] = c;
    }
    return crcTable;
}

var crc32 = function(str) {
    var crcTable = window.crcTable || (window.crcTable = makeCRCTable());
    var crc = 0 ^ (-1);

    for (var i = 0; i < str.length; i++ ) {
        crc = (crc >>> 8) ^ crcTable[(crc ^ str.charCodeAt(i)) & 0xFF];
    }

    return (crc ^ (-1)) >>> 0;
};