"""Generate the offline OpenAPI contract and Markdown index; fail on controller coverage drift."""
import json,re,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
C='/api/communities/{id}'
models={
 'Problem':'status:i code:s title:?s','Id':'id:i','Health':'status:s','Site':'demo:b controlled:?b registration:?b writes:?b','Ticket':'ticket:s','Token':'token:s header:s','Handle':'handle:s',
 'Registration':'handle:s password:s ticket:?s website:?s','Login':'username:s password:s','PasswordChange':'currentPassword:s newPassword:s',
 'Named':'name:s restricted:b','Community':'id:i name:s restricted:b role:s','Board':'id:i name:s private:b writable:b moderatable:b',
 'Role':'id:i name:s board_id:?i capability:s holders:s','Grant':'name:s boardId:?i capability:s','Duty':'board_id:i handle:s',
 'Member':'handle:s role:s','ChangeRole':'role:s','Destination':'communityId:i','Intent':'id:i kind:s recipient:s expires_at:t','Invitation':'id:i community_id:i name:s expires_at:t',
 'Draft':'title:s body:s tags:?ss','Edit':'title:s body:s version:i','Flags':'locked:b pinned:b version:i','ReplyDraft':'body:s parentId:?i',
 'Reply':'id:i author:s parent_id:?i body:s created_at:t','Post':'id:i board_id:i board_name:s title:s author:s pinned:b locked:b created_at:t tags:s reply_count:i last_activity:t',
 'Entry':'id:i community_id:i community_name:s board_id:i board_name:s title:s author:s pinned:b locked:b created_at:t tags:s reply_count:i last_activity:t',
 'Detail':'id:i board_id:i board_name:s title:s author:s body:s version:i pinned:b locked:b writable:b moderatable:b tags:s saved:b hasMoreReplies:b created_at:t replies:*Reply',
 'Overview':'members:i posts:i replies:i week:i requests:i reports:i last_activity:?t','Audit':'id:i actor:s action:s target:s occurred_at:t',
 'Report':'postId:i replyId:?i reason:s','Reason':'reason:s','Decision':'outcome:s reason:s','Review':'outcome:s reason:s',
 'Case':'id:i post_id:i reply_id:?i reporter:s author:s evidence:s reason:s status:s reviewer:?s rationale:?s appeal:?s second_reviewer:?s resolution:?s moderatable:b',
 'BioEdit':'bio:s visible:b','Profile':'handle:s bio:s bio_visible:b','ProfilePost':'community_id:i id:i title:s','Count':'count:i',
 'Notice':'id:i kind:s community_id:?i name:?s post_id:?i unread:b created_at:t',
 'Search':'query:s mode:s board:?i page:?i sort:?s filter:?s','Similar':'board:i title:s body:s','Results':'effectiveMode:s status:s items:*Hit hasMore:b',
 'Hit':'id:i board_id:i board_name:s title:s summary:s author:s content_version:i score:n created_at:t'}
policies={'open':'Public. Resource reads apply current community and board visibility.','user':'Signed-in account; operations concern the current account.',
 'member':'Current community member. Hidden resources remain unavailable.','manager':'Owner or administrator within the community.',
 'owner':'Current community owner only.','writer':'Current board write permission; locked discussions reject ordinary writes.',
 'author':'Author with current board write permission and matching content version.','mod':'Current board moderation permission and matching version.',
 'case':'Visible case participant or assigned moderator. Decisions require a board moderator independent of author and reporter; appeal requires the affected author; review requires a different moderator.',
 'roles':'Owner only. Assignments and board scopes must belong to the same community.',
 'manageMember':'Tenant manager. Administrators have restricted target roles and cannot delegate administrator status.',
 'intent':'Pending, unexpired intent. Only its recipient can accept an invite; a tenant manager approves/rejects requests or revokes invitations.'}
# category, verb, path, input, output, policy, success code, optional query parameters
routes="""
System GET /api/health - Health open 200 probe
System GET /api/site - Site open 200
Authentication GET /api/auth/csrf - Token open 200
Authentication GET /api/auth/registration-ticket - Ticket open 200
Authentication POST /api/auth/login Login - open 204
Authentication POST /api/auth/logout - - user 204
Authentication POST /api/auth/register Registration - open 201
Authentication GET /api/auth/me - Handle user 200
Authentication POST /api/auth/password PasswordChange - user 204
Communities GET /api/communities - *Community open 200
Communities POST /api/communities Named Id user 201
Communities GET C - Community open 200
Communities GET C/overview - Overview manager 200
Boards GET C/boards - *Board open 200
Boards POST C/boards Named Id manager 200
Membership POST C/join - - user 200
Membership POST C/leave - - member 200
Membership GET C/members - *Member manager 200
Membership POST C/members Handle - manager 200
Membership PUT C/members/{target} ChangeRole - manageMember 200
Membership DELETE C/members/{target} - - manageMember 200
Membership POST C/invitations Handle - manager 200
Membership POST /api/membership/requests Destination - user 200
Membership GET C/intents - *Intent manager 200
Membership GET /api/membership/invitations - *Invitation user 200
Membership POST C/intents/{intent}/{operation} - - intent 200
Membership POST C/owner Handle - owner 200
Roles GET C/roles - *Role roles 200
Roles GET C/duties - *Duty roles 200
Roles POST C/roles Grant - roles 200
Roles PUT C/roles/{role} Grant - roles 200
Roles DELETE C/roles/{role} - - roles 200
Roles PUT C/roles/{role}/members/{target} - - roles 200
Roles DELETE C/roles/{role}/members/{target} - - roles 200
Roles PUT C/boards/{board}/moderators/{target} - - roles 200
Roles DELETE C/boards/{board}/moderators/{target} - - roles 200
Discussions GET /api/discussions - *Entry open 200 sort,page
Discussions GET C/posts - *Post open 200 board,q,tag,sort,filter,page
Discussions POST C/boards/{board}/posts Draft Id writer 200
Discussions GET C/posts/{post} - Detail open 200 replyPage
Discussions PUT C/posts/{post} Edit - author 200
Discussions DELETE C/posts/{post} - - author 200 version
Discussions PUT C/posts/{post}/flags Flags - mod 200
Discussions POST C/posts/{post}/replies ReplyDraft Id writer 200
Discussions GET /api/bookmarks - *Entry user 200 page
Discussions PUT C/posts/{post}/bookmark - - user 200
Discussions DELETE C/posts/{post}/bookmark - - user 200
Moderation GET C/reports - *Case case 200
Moderation POST C/reports Report Id member 200
Moderation POST C/reports/{ticket}/decision Decision - case 200
Moderation POST C/reports/{ticket}/appeal Reason - case 200
Moderation POST C/reports/{ticket}/review Review - case 200
Moderation GET C/audit - *Audit manager 200
Notifications GET /api/notifications - *Notice user 200
Notifications GET /api/notifications/unread-count - Count user 200
Notifications POST /api/notifications/{id}/read - - user 200
Profiles PUT /api/profiles/me BioEdit - user 200
Profiles GET /api/profiles/{handle} - Profile user 200
Profiles GET /api/profiles/me/posts - *ProfilePost user 200
Search POST C/search Search Results open 200
Search POST C/search/related/{post} - Results open 200
Search POST C/search/duplicates Similar Results writer 200
""".strip().splitlines()

def schema(t):
    if t.startswith('?'):return {**schema(t[1:]),'nullable':True}
    if t.startswith('*'):return {'type':'array','items':schema(t[1:])}
    if t=='ss':return {'type':'array','maxItems':5,'items':{'type':'string','maxLength':24}}
    return {'i':{'type':'integer','format':'int64'},'s':{'type':'string'},'n':{'type':'number'},'b':{'type':'boolean'},'t':{'type':'string','format':'date-time'}}.get(t,{'$ref':'#/components/schemas/'+t})

def generate():
    schemas={}
    for name,line in models.items():
        fields=dict(item.split(':') for item in line.split())
        schemas[name]={'type':'object','properties':{k:schema(t) for k,t in fields.items()}}
        required=[k for k,t in fields.items() if not t.startswith('?')]
        if required:schemas[name]['required']=required
    for model,k,choices in [('Search','mode','FTS KEYWORD SEMANTIC HYBRID'),('Grant','capability','READ WRITE MODERATE'),('ChangeRole','role','MEMBER MODERATOR ADMINISTRATOR BANNED'),('Decision','outcome','HIDE DISMISS'),('Review','outcome','UPHOLD RESTORE')]:
        schemas[model]['properties'][k]['enum']=choices.split()
    paths={}; index=[]
    for line in routes:
        group,method,path,inp,out,policy,status,*query=line.split()
        path=C+path[1:] if path.startswith('C') else path
        desc=policies[policy]; mime='application/x-www-form-urlencoded' if inp=='Login' else 'application/json'
        op={'tags':[group],'description':desc,'security':[{}, {'session':[]}] if policy=='open' else [{'session':[]}],
            'responses':{status:{'description':'Success'},'default':{'$ref':'#/components/responses/Problem'}}}
        params=[]
        for k in re.findall(r'{(\w+)}',path):
            params.append({'name':k,'in':'path','required':True,'schema':schema('s' if k in ('target','operation','handle') else 'i')})
        for k in query[0].split(',') if query else []:
            params.append({'name':k,'in':'query','required':k=='version','schema':schema('i' if k in ('page','replyPage','version','board') else 's')})
        if method!='GET':params.append({'name':'X-CSRF-TOKEN','in':'header','required':True,'schema':schema('s'),'description':'Use the token and header name returned by GET /api/auth/csrf in the same session.'})
        for param in params:
            name=param['name']
            choices={'operation':['accept','revoke','approve','reject'],'probe':['overall','readiness','liveness'],'filter':['all','pinned','locked'],'sort':['newest','active'] if path=='/api/discussions' else ['newest','oldest']}
            if name in choices:param['schema']['enum']=choices[name]
        if params:op['parameters']=params
        if inp!='-':op['requestBody']={'required':True,'content':{mime:{'schema':schema(inp)}}}
        if out!='-':op['responses'][status]['content']={'application/json':{'schema':schema(out)}}
        paths.setdefault(path,{})[method.lower()]=op
        index.append(f'| {group} | `{method} {path}` | {inp} → {out} | {desc} |')
    api={'openapi':'3.0.3','info':{'title':'CommunityPlatform API','version':'0.1.0-rc','description':'Same-origin cookie sessions with CSRF. The read-only demo blocks account and content changes.'},'paths':paths,
        'components':{'securitySchemes':{'session':{'type':'apiKey','in':'cookie','name':'JSESSIONID'}},'schemas':schemas,
         'responses':{'Problem':{'description':'400 validation, 401 authentication, 403 permission or CSRF, 404 unavailable resource, 409 conflict, 429 auth budget or 503 health. JSON problem bodies carry stable codes where applicable.','content':{'application/problem+json':{'schema':schema('Problem')}}}}}}
    return api,index

def controllers():
    expected={('post','/api/auth/login'),('post','/api/auth/logout')}
    for file in (ROOT/'backend/src/main/java').rglob('*.java'):
        src=file.read_text(encoding='utf8')
        base=re.search(r'@RequestMapping\("([^"]+)',src)
        for verb,path in re.findall(r'@(Get|Post|Delete|Put)Mapping(?:\("([^"]*)"\))?',src):
            expected.add((verb.lower(),(base[1] if base else '')+path))
    return expected

if __name__=='__main__':
    api,rows=generate()
    operations={(m,p) for p,methods in api['paths'].items() for m in methods}
    assert operations==controllers(),operations^controllers()
    intro="""# HTTP API

[OpenAPI 3.0 document](openapi.json). The portfolio exposes a static contract. To exercise a write, fetch /api/auth/csrf, retain its session cookie, and send its token using the returned header name. Login takes form-encoded username and password. Controlled registration also requires an open gate, a same-session ticket aged 2 seconds to 10 minutes, and an empty website field. A resource quota returns 409; rate budgets return 429 and Retry-After. Refresh the token after login. A successful password change signs out prior sessions. A shareable request link can submit a pending request; an invitation is tied to an authenticated recipient.

| Group | Endpoint | Request → response | Authorization |
|---|---|---|---|
"""
    files={'openapi.json':json.dumps(api,ensure_ascii=False,indent=1)+'\n','README.md':intro+'\n'.join(rows)+'\n'}
    for name,content in files.items():
        target=ROOT/'docs/api'/name
        if '--check' in sys.argv: assert target.read_text(encoding='utf8')==content
        else:target.parent.mkdir(parents=True,exist_ok=True);target.write_text(content,encoding='utf8',newline='\n')
    print(len(operations),'documented method/path pairs')
