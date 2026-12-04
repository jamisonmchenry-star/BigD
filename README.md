# BigD — Klondike Solitaire and Multi-Cloud Terraform

**Final Project: Cloud Application and Multi-Cloud Terraform (300 points)**  
**Due:** Friday, December 11, 2026, at 11:59 PM

## Project overview

For my final project, I developed a browser-based **Klondike Solitaire (draw three)** game and used **Terraform** to manage its hosting infrastructure. I successfully deployed the application to **Microsoft Azure App Service** in development and production environments during the semester. This repository also includes the Terraform I would use to host the same game on **Amazon Web Services (AWS)** and **Google Cloud Platform (GCP)**.

**Deployment status:** Azure was deployed and tested during development. The AWS and GCP configurations are **written examples and have not been deployed**, as allowed by the assignment. Azure resources may be shut down after demonstration to conserve credits; the application code and Terraform remain in this repository.

## The application

The game is built with HTML, CSS, and plain JavaScript, served locally or on Azure by a small Node.js HTTP server. No database, external art assets, JavaScript frameworks, or paid APIs are required.

Features include:

- Three-card draws and unlimited stock redeals
- Standard Klondike tableau and foundation rules
- Drag-and-drop and click/tap-to-move
- Double-click to send a card to a preferred legal destination (foundation first)
- Hint, Undo, New Game, score, timer, and saved browser progress
- More selective hints that avoid simple back-and-forth suggestions
- Automatic foundation completion when a legal finishing sequence is available

Hints are heuristic; the game does not guarantee solving every possible deal. Saved progress uses the browser's `localStorage` and is not synchronized across devices.

## Repository layout

```text
BigD/
├── app/
│   ├── index.html       # Webpage and card-table elements
│   ├── style.css        # Card appearance and responsive layout
│   ├── game.js          # Rules, dealing, movement, hints and auto-complete
│   ├── server.js        # Node.js server for local/Azure
│   └── package.json     # Node.js start script
├── environments/
│   ├── dev.tfvars       # Azure development settings
│   └── prod.tfvars      # Azure production settings
├── aws/                 # AWS S3 + CloudFront Terraform (not deployed)
│   ├── providers.tf
│   ├── variables.tf
│   ├── main.tf
│   └── outputs.tf
├── gcp/                 # GCP Cloud Storage Terraform (not deployed)
│   ├── providers.tf
│   ├── variables.tf
│   ├── main.tf
│   ├── outputs.tf
│   └── terraform.tfvars.example
├── main.tf              # Azure infrastructure
├── providers.tf
├── variables.tf
├── outputs.tf
├── .terraform.lock.hcl
├── .gitignore
└── README.md
```

## Run Solitaire locally

Requires Node.js 20 or newer:

```bash
node --check app/game.js
node --check app/server.js
node app/server.js
```

Open **http://localhost:8080** in a browser. Press **Control+C** to stop the local server. Alternatively, run `npm start --prefix app`.

## Azure — Terraform used and tested

**Architecture:** Terraform creates a resource group, a Linux App Service plan, a Linux Node.js web app, a Storage account, Log Analytics, and Application Insights. Optional SQL and PostgreSQL resources are disabled in the supplied environment files. A `random` resource adds a suffix to globally unique names. Terraform workspaces separate **dev** and **prod**.

The dev environment uses an F1 App Service plan and production uses B1 (a paid tier). The server reads the `ENVIRONMENT` setting to display DEV or PROD on the website.

Provisioning example (only when recreating resources is required):

```bash
az login
az account set --subscription "Azure for Students"
export ARM_SUBSCRIPTION_ID=$(az account show --query id --output tsv)
terraform init
terraform workspace select dev     # Create once with: terraform workspace new dev
terraform plan -var-file="environments/dev.tfvars"
terraform apply -var-file="environments/dev.tfvars"
```

Build and deploy the app to the active Azure workspace:

```bash
(cd app && zip -r ../app.zip package.json server.js index.html style.css game.js)
az webapp deploy \
  --resource-group "$(terraform output -raw resource_group_name)" \
  --name "$(terraform output -raw web_app_name)" \
  --src-path app.zip --type zip
terraform output -raw web_app_url
```

The `prod` workspace follows the same steps using `environments/prod.tfvars`. Both environments were previously tested with the browser application.

When finished, destroy resources **only after checking the current workspace and reviewing the plan**:

```bash
terraform workspace select prod
terraform destroy -var-file="environments/prod.tfvars"
terraform workspace select dev
terraform destroy -var-file="environments/dev.tfvars"
```

Cloud resources do **not** have to remain online after the assignment is submitted.

## AWS — Terraform written, not deployed

**Files:** `aws/providers.tf`, `aws/main.tf`, `aws/variables.tf`, `aws/outputs.tf`

**Design:** An Amazon S3 bucket stores `index.html`, `style.css`, and `game.js`. The bucket is private, and a CloudFront distribution delivers the static game using HTTPS. An Origin Access Control and an S3 bucket policy restrict object reads to the intended CloudFront distribution. Terraform also uploads the game files and outputs the website URL.

The Node.js server is not needed here because Solitaire's interactive logic runs entirely in the browser. The optional `/api/environment` endpoint is unavailable on static hosting, but it is not necessary for gameplay.

The AWS module would be run separately from the repository root Azure configuration:

```bash
cd aws
terraform init
terraform fmt -check
terraform validate
# terraform plan      # Only with configured AWS credentials
# terraform apply     # NOT required for the assignment; may incur charges
```

**Possible limitations:** Requires working AWS credentials/permissions, a globally unique S3 bucket name, and CloudFront deployment time. CloudFront/S3 can incur charges. This design has **not** been tested against an actual AWS account.

## Google Cloud — Terraform written, not deployed

**Files:** `gcp/providers.tf`, `gcp/main.tf`, `gcp/variables.tf`, `gcp/outputs.tf`

**Design:** Google Cloud Storage stores and serves the same three front-end files. Terraform creates a uniquely named bucket, uploads the site files, gives visitors permission to read them, and outputs a browser-accessible HTTPS object URL. `index.html` uses relative links so that `style.css` and `game.js` resolve correctly from the bucket's object URL.

The GCP module also runs independently:

```bash
cd gcp
terraform init
terraform fmt -check
terraform validate
# terraform plan -var="project_id=YOUR_REAL_GCP_PROJECT_ID"
# terraform apply -var="project_id=YOUR_REAL_GCP_PROJECT_ID"
# NOT required for the assignment; may incur charges
```

**Possible limitations:** A real Google Cloud project with billing/permissions is necessary to deploy. An organization-level **Public Access Prevention** policy may forbid the `allUsers` permission, requiring a different architecture such as Cloud Run or an external HTTPS load balancer. The public Cloud Storage object link works for a small static demo, but it does **not** provide the same Node.js environment endpoint, domain configuration, or CDN as the Azure/AWS designs. I have **not** deployed this module or verified it against a live GCP project.

## Why the cloud architectures differ

The *same playable Solitaire game* can be served in two ways:

| Cloud platform | Architecture | Why it fits |
| --- | --- | --- |
| Microsoft Azure | Linux App Service + Node.js | Hosts the full Node.js server; lets me practice workspaces, dev/prod, monitoring, and CLI ZIP deployment. |
| AWS | Private S3 + CloudFront | Uses static hosting with HTTPS, restricted bucket access, and a content distribution service. |
| GCP | Cloud Storage static objects | Shows the simplest object-storage hosting approach for HTML/CSS/JS. |

The website's game rules and interface run in the browser, so **only the optional `/api/environment` indicator** is lost on static AWS and GCP hosting. The actual game does not depend on a backend database or service.

## Challenges and what I learned

- Terraform workspaces and `.tfvars` files keep development and production resources separate, but **the selected workspace must match the intended `.tfvars` file**.
- Azure App Service needs the Node.js application files at the **root of the deployment ZIP**, not an extra nested `app/` directory.
- Draw-three Solitaire and auto-move logic require careful game-state tracking, including waste-pile order, legal foundations, and avoiding repetitive hints.
- Static hosting differs from Node.js hosting: browser code works without a server, but URL paths must be **relative** when serving files from a storage bucket path.
- AWS and GCP use different Terraform resource types, IAM models, and public access rules even when hosting the same application.
- Planning for cloud cleanup matters because App Service, S3, CloudFront, and Cloud Storage resources can incur charges.

## How I used AI

I used ChatGPT to brainstorm different website ideas, help write the Solitaire game's JavaScript, troubleshoot hint behavior and automatic completion, explain Terraform syntax, suggest multi-cloud architectures, and review my documentation. I tested the application locally and on Azure, compared the Terraform concepts across platforms, and kept notes on gaps or assumptions instead of claiming that the AWS/GCP deployments were completed.

## Security and submission notes

The repository should include application source, Terraform files, and this README. It should **not** include `.terraform/`, `terraform.tfstate` or backups, `terraform.tfstate.d/`, saved Terraform plans, `.git/` as an archived folder, or local deployment ZIP files. Terraform state can contain secrets. The `.gitignore` prevents these files from being newly staged.

**Course submission:** Submit the GitHub repository URL (or a clean ZIP of its source files). AWS and GCP are *written only* as requested by the instructor. Terraform validation and any live cloud execution should only be reported as completed after you actually run and verify them.
